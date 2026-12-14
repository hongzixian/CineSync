const PALETTE = ['#7c9cff', '#5eead4', '#f0abfc', '#fbbf24', '#fb7185', '#a3e635', '#38bdf8', '#c084fc'];

function colorFor(userId) {
  let hash = 0;
  for (const ch of String(userId)) hash = (hash * 31 + ch.codePointAt(0)) % 100000;
  return PALETTE[hash % PALETTE.length];
}

/**
 * Authoritative playback state for every live room plus presence tracking.
 * The server is the clock: clients reconcile against it every few seconds,
 * so pause / seek / play from any participant lands everywhere else.
 */
export class RoomHub {
  constructor({ io, store, cfg, media, transcoder, live }) {
    this.io = io;
    this.store = store;
    this.cfg = cfg;
    this.media = media;
    this.transcoder = transcoder;
    this.live = live;
    this.rooms = new Map();
  }

  #state(roomId) {
    let state = this.rooms.get(roomId);
    if (!state) {
      state = {
        playback: { paused: true, position: 0, updatedAt: Date.now(), rate: 1 },
        viewers: new Map(),
        duration: 0,
        lastAction: null,
      };
      this.rooms.set(roomId, state);
    }
    return state;
  }

  playbackSnapshot(roomId) {
    const state = this.#state(roomId);
    const { playback } = state;
    let position = this.position(roomId);
    if (state.duration > 0) position = Math.min(position, state.duration);
    return {
      paused: playback.paused,
      position,
      updatedAt: playback.updatedAt,
      serverTime: Date.now(),
    };
  }

  position(roomId) {
    const { playback } = this.#state(roomId);
    if (playback.paused) return playback.position;
    return playback.position + ((Date.now() - playback.updatedAt) / 1000) * playback.rate;
  }

  viewerList(roomId) {
    const state = this.#state(roomId);
    const byUser = new Map();
    for (const viewer of state.viewers.values()) {
      if (!byUser.has(viewer.userId)) byUser.set(viewer.userId, viewer);
    }
    return [...byUser.values()].map(({ userId, name, color }) => ({ id: userId, name, color }));
  }

  broadcastViewers(roomId) {
    const viewers = this.viewerList(roomId);
    this.io.to(`room:${roomId}`).emit('viewers', { count: viewers.length, viewers });
  }

  async join(socket, room, duration = 0) {
    const state = this.#state(room.id);
    if (duration > 0) state.duration = duration;
    const user = socket.data.user;
    const alreadyInside = [...state.viewers.values()].some((v) => v.userId === user.id);
    if (!alreadyInside && this.viewerList(room.id).length >= this.cfg.roomMaxViewers) {
      return { ok: false, error: `房间人数已满（上限 ${this.cfg.roomMaxViewers} 人）` };
    }

    socket.join(`room:${room.id}`);
    socket.data.roomId = room.id;
    state.viewers.set(socket.id, {
      userId: user.id,
      name: user.displayName,
      color: colorFor(user.id),
      joinedAt: Date.now(),
    });
    this.broadcastViewers(room.id);

    const item = await this.media.get(room.mediaId);
    const hls = item && this.cfg.transcodeMode === 'vod' ? await this.transcoder.getState(item) : null;

    return {
      ok: true,
      snapshot: {
        room: { id: room.id, name: room.name, mediaId: room.mediaId, ownerId: room.ownerId },
        media: item,
        playback: this.playbackSnapshot(room.id),
        viewers: this.viewerList(room.id),
        hls: item && hls ? this.transcoder.serialize(item, hls) : null,
        live: item && this.cfg.transcodeMode === 'live' && this.live ? this.live.info(item) : null,
      },
    };
  }

  leave(socket) {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const state = this.rooms.get(roomId);
    if (state) {
      state.viewers.delete(socket.id);
      this.broadcastViewers(roomId);
      // 最后一位观众离开后暂停权威时钟，避免空房间无限“播放”到片尾
      if (state.viewers.size === 0) {
        state.playback.paused = true;
        state.playback.position = Math.min(this.position(roomId), state.duration || this.position(roomId));
        state.playback.updatedAt = Date.now();
      }
    }
    socket.leave(`room:${roomId}`);
    socket.data.roomId = null;
  }

  update(socket, roomId, action, position) {
    const state = this.#state(roomId);
    const user = socket.data.user;
    let pos = Number(position);
    if (!Number.isFinite(pos) || pos < 0) pos = 0;
    if (state.duration > 0) pos = Math.min(pos, state.duration);
    pos = Math.round(pos * 1000) / 1000;

    if (action === 'play') state.playback.paused = false;
    if (action === 'pause') state.playback.paused = true;
    state.playback.position = pos;
    state.playback.updatedAt = Date.now();
    state.lastAction = { action, by: user.id, at: state.playback.updatedAt };

    const payload = {
      paused: state.playback.paused,
      position: pos,
      updatedAt: state.playback.updatedAt,
      serverTime: Date.now(),
      action,
      by: { id: user.id, name: user.displayName },
    };
    socket.to(`room:${roomId}`).emit('sync:state', payload);
    return payload;
  }

  clock(roomId) {
    const state = this.#state(roomId);
    this.io.to(`room:${roomId}`).emit('sync:clock', {
      position: this.position(roomId),
      paused: state.playback.paused,
      serverTime: Date.now(),
    });
  }

  closeRoom(roomId) {
    this.io.to(`room:${roomId}`).emit('room:closed', { roomId });
    this.rooms.delete(roomId);
    this.io.in(`room:${roomId}`).socketsLeave(`room:${roomId}`);
  }
}
