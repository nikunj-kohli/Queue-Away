import { API_BASE_URL } from '../config/apiBaseUrl.js';
const CHAT_CACHE_TTL_MS = 8000;
const chatListCache = new Map();
const threadCache = new Map();
const chatListInFlight = new Map();
const threadInFlight = new Map();

const authHeaders = (accessToken) => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${accessToken}`,
});

const request = async (path, accessToken, options = {}) => {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(isFormData ? { Authorization: `Bearer ${accessToken}` } : authHeaders(accessToken)),
      ...(options.headers || {}),
    },
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(payload?.message || 'Chat request failed');
  }

  return payload;
};

export const chatService = {
  async fetchChats(accessToken) {
    const cacheKey = accessToken || 'anonymous';
    const cached = chatListCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CHAT_CACHE_TTL_MS) {
      return cached.data;
    }

    if (chatListInFlight.has(cacheKey)) {
      return chatListInFlight.get(cacheKey);
    }

    const pending = request('/messages/chats', accessToken)
      .then((payload) => {
        const data = payload.chats || [];
        chatListCache.set(cacheKey, { at: Date.now(), data });
        return data;
      })
      .finally(() => {
        chatListInFlight.delete(cacheKey);
      });

    chatListInFlight.set(cacheKey, pending);
    return pending;
  },

  async fetchThread(accessToken, otherUserId) {
    const cacheKey = `${accessToken || 'anonymous'}:${otherUserId}`;
    const cached = threadCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CHAT_CACHE_TTL_MS) {
      return cached.data;
    }

    if (threadInFlight.has(cacheKey)) {
      return threadInFlight.get(cacheKey);
    }

    const pending = request(`/messages/thread/${encodeURIComponent(otherUserId)}`, accessToken)
      .then((payload) => {
        const data = (payload.messages || []).map((message) => ({
          ...message,
          timestamp: { toDate: () => new Date(message.timestamp) },
        }));

        threadCache.set(cacheKey, { at: Date.now(), data });
        return data;
      })
      .finally(() => {
        threadInFlight.delete(cacheKey);
      });

    threadInFlight.set(cacheKey, pending);
    return pending;
  },

  async sendMessage(accessToken, messageData) {
    const payload = await request('/messages', accessToken, {
      method: 'POST',
      body: JSON.stringify(messageData),
    });

    chatListCache.delete(accessToken || 'anonymous');
    threadCache.delete(`${accessToken || 'anonymous'}:${messageData.receiverId}`);

    return {
      ...payload.message,
      timestamp: { toDate: () => new Date(payload.message.timestamp) },
    };
  },

  async deleteMessage(accessToken, messageId) {
    const payload = await request(`/messages/${messageId}`, accessToken, {
      method: 'DELETE',
    });
    return payload;
  },

  async uploadChatMedia(accessToken, file) {
    const formData = new FormData();
    formData.append('file', file);

    const payload = await request('/messages/upload', accessToken, {
      method: 'POST',
      body: formData,
    });

    return payload.media;
  },

  async markMessagesAsRead(accessToken, otherUserId) {
    await request(`/messages/thread/${encodeURIComponent(otherUserId)}/read`, accessToken, {
      method: 'POST',
    });

    chatListCache.delete(accessToken || 'anonymous');
    threadCache.delete(`${accessToken || 'anonymous'}:${otherUserId}`);
  },
};
