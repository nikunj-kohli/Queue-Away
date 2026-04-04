import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { MessageCircle, Search } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { chatService } from '../../services/chatService.js';
import { format } from 'date-fns';

let lastChatListSyncAt = 0;

const ChatList = ({ onChatSelect }) => {
  const { currentUser, accessToken } = useAuth();
  const [chats, setChats] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!currentUser || !accessToken) return;

    let isMounted = true;
    let lastSnapshot = '';
    let timerId = null;
    let failureCount = 0;

    const scheduleNext = () => {
      if (!isMounted) return;
      const base = document.visibilityState === 'visible' ? 20000 : 90000;
      const backoffMultiplier = Math.min(2 ** failureCount, 8);
      timerId = window.setTimeout(loadChats, base * backoffMultiplier);
    };

    const loadChats = async () => {
      const now = Date.now();
      if (now - lastChatListSyncAt < 5000) {
        scheduleNext();
        return;
      }

      try {
        const nextChats = await chatService.fetchChats(accessToken);
        if (!isMounted) return;

        lastChatListSyncAt = now;

        const nextSnapshot = JSON.stringify(nextChats.map((chat) => [chat.id, chat.lastMessage, chat.lastMessageTime, chat.unreadCount]));
        if (nextSnapshot === lastSnapshot) return;

        lastSnapshot = nextSnapshot;
        failureCount = 0;

        setChats(
          nextChats.map((chat) => ({
            ...chat,
            lastMessageTime: chat.lastMessageTime,
          }))
        );
      } catch (error) {
        console.error('Failed to load chats:', error);
        failureCount += 1;
      } finally {
        scheduleNext();
      }
    };

    loadChats();
    const handleFocus = () => loadChats();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadChats();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      if (timerId) clearTimeout(timerId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentUser, accessToken]);

  const filteredChats = useMemo(
    () => chats.filter((chat) => chat.businessName.toLowerCase().includes(searchTerm.toLowerCase())),
    [chats, searchTerm]
  );

  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    const date = timestamp?.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diffInHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60);

    if (diffInHours < 24) {
      return format(date, 'HH:mm');
    }
    return format(date, 'MMM dd');
  };

  return (
    <div className="max-w-md mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="apple-glass-card p-6"
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Messages
          </h2>
          <MessageCircle className="w-6 h-6" style={{ color: 'var(--accent-primary)' }} />
        </div>

        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search conversations..."
            className="apple-input w-full pl-10"
          />
        </div>

        <div className="space-y-2">
          {filteredChats.length > 0 ? (
            filteredChats.map((chat) => (
              <motion.div
                key={chat.id}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onChatSelect(chat.businessId, chat.businessName)}
                className="p-4 rounded-lg cursor-pointer transition-all hover:shadow-md dark:hover:bg-slate-700/50 light:hover:bg-blue-50"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center flex-shrink-0">
                    <span className="text-white font-medium">{chat.businessName.charAt(0)}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                        {chat.businessName}
                      </h3>
                      <span className="text-xs ml-2 flex-shrink-0" style={{ color: 'var(--text-tertiary)' }}>
                        {formatTime(chat.lastMessageTime)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-sm truncate" style={{ color: 'var(--text-secondary)' }}>
                        {chat.lastMessage}
                      </p>
                      {chat.unreadCount > 0 && (
                        <span className="bg-red-500 text-white text-xs rounded-full px-2 py-1 min-w-[20px] text-center ml-2 flex-shrink-0">
                          {chat.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="text-center py-8">
              <MessageCircle className="w-12 h-12 mx-auto mb-4" style={{ color: 'var(--text-tertiary)' }} />
              <p style={{ color: 'var(--text-secondary)' }}>No conversations yet</p>
              <p className="text-sm" style={{ color: 'var(--text-tertiary)' }}>
                Start a conversation to see it here
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default ChatList;