import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Send, X, Phone, Video, MoreVertical, Paperclip, Smile, Trash2, Download } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { chatService } from '../../services/chatService.js';
import { format } from 'date-fns';

let lastChatThreadSyncAt = 0;

const ChatWindow = ({ businessId, businessName, onClose }) => {
  const { currentUser, accessToken } = useAuth();
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const messagesEndRef = useRef(null);
  const mediaInputRef = useRef(null);
  const quickActions = [
    'Can you confirm my booking status?',
    'I may be 10 minutes late. Is that okay?',
    'Can we move this to the next available slot?',
    'I have arrived at the location.',
  ];

  useEffect(() => {
    if (!currentUser || !accessToken || !businessId) return;

    let isMounted = true;
    let lastSnapshot = '';
    let timerId = null;
    let failureCount = 0;

    const scheduleNext = () => {
      if (!isMounted) return;
      const base = document.visibilityState === 'visible' ? 15000 : 90000;
      const backoffMultiplier = Math.min(2 ** failureCount, 8);
      timerId = window.setTimeout(loadMessages, base * backoffMultiplier);
    };

    const loadMessages = async () => {
      const now = Date.now();
      if (now - lastChatThreadSyncAt < 5000) {
        scheduleNext();
        return;
      }

      try {
        const nextMessages = await chatService.fetchThread(accessToken, businessId);
        if (!isMounted) return;

        lastChatThreadSyncAt = now;

        const nextSnapshot = JSON.stringify(nextMessages.map((message) => [message.id, message.senderId, message.message, message.timestamp]));
        if (nextSnapshot !== lastSnapshot) {
          lastSnapshot = nextSnapshot;
          setMessages(nextMessages);
        }

        const hasUnreadFromOtherUser = nextMessages.some(
          (message) => message.senderId === businessId && !message.read
        );

        if (hasUnreadFromOtherUser) {
          await chatService.markMessagesAsRead(accessToken, businessId);
        }

        failureCount = 0;
      } catch (error) {
        console.error('Failed to load messages:', error);
        failureCount += 1;
      } finally {
        scheduleNext();
      }
    };

    loadMessages();
    const handleFocus = () => loadMessages();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadMessages();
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
  }, [currentUser, accessToken, businessId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !currentUser || !accessToken) return;

    setLoading(true);
    try {
      await chatService.sendMessage(accessToken, {
        senderId: currentUser.uid,
        senderName: currentUser.displayName || currentUser.email || 'User',
        receiverId: businessId,
        receiverName: businessName,
        message: newMessage.trim(),
        type: 'text',
      });
      const nextMessages = await chatService.fetchThread(accessToken, businessId);
      setMessages(nextMessages);
      setNewMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleMediaPick = () => {
    mediaInputRef.current?.click();
  };

  const handleMediaUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';

    if (!file || !currentUser || !accessToken) return;

    const type = file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : null;
    if (!type) return;

    setUploading(true);
    try {
      const media = await chatService.uploadChatMedia(accessToken, file);
      await chatService.sendMessage(accessToken, {
        senderId: currentUser.uid,
        senderName: currentUser.displayName || currentUser.email || 'User',
        receiverId: businessId,
        receiverName: businessName,
        message: media.url,
        type,
        publicId: media.publicId,
      });

      const nextMessages = await chatService.fetchThread(accessToken, businessId);
      setMessages(nextMessages);
    } catch (error) {
      console.error('Error uploading media:', error);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMessage = async (messageId) => {
    if (!currentUser || !accessToken) return;
    if (!window.confirm('Delete this message?')) return;

    try {
      await chatService.deleteMessage(accessToken, messageId);
      const nextMessages = await chatService.fetchThread(accessToken, businessId);
      setMessages(nextMessages);
    } catch (error) {
      console.error('Error deleting message:', error);
    }
  };

  const handleDownloadMedia = (url, type) => {
    const link = document.createElement('a');
    link.href = url;
    const ext = type === 'video' ? 'mp4' : 'jpg';
    link.download = `download-${Date.now()}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const sendQuickAction = async (text) => {
    if (!currentUser || !accessToken || !text) return;
    setLoading(true);
    try {
      await chatService.sendMessage(accessToken, {
        senderId: currentUser.uid,
        senderName: currentUser.displayName || currentUser.email || 'User',
        receiverId: businessId,
        receiverName: businessName,
        message: text,
        type: 'text',
      });
      const nextMessages = await chatService.fetchThread(accessToken, businessId);
      setMessages(nextMessages);
    } catch (error) {
      console.error('Error sending quick action:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatMessageTime = (timestamp) => {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return format(date, 'HH:mm');
  };

  const messageItems = useMemo(() => messages, [messages]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      className="apple-glass-card flex h-full w-full flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between p-4 border-b" style={{ borderColor: 'var(--border-color)' }}>
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
            <span className="text-white font-medium text-sm">{businessName.charAt(0)}</span>
          </div>
          <div>
            <h3 className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              Conversation
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Online
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <button className="p-2 rounded-lg hover:bg-blue-100 transition-colors">
            <Phone className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
          </button>
          <button className="p-2 rounded-lg hover:bg-blue-100 transition-colors">
            <Video className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
          </button>
          <button className="p-2 rounded-lg hover:bg-blue-100 transition-colors">
            <MoreVertical className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
          </button>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-red-100 transition-colors">
            <X className="w-4 h-4 text-red-500" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="flex flex-wrap gap-2">
          {quickActions.map((action) => (
            <button
              key={action}
              type="button"
              onClick={() => sendQuickAction(action)}
              className="text-xs rounded-full border border-blue-200 bg-blue-50 text-blue-700 px-3 py-1.5 hover:bg-blue-100 transition-colors"
              disabled={loading}
            >
              {action}
            </button>
          ))}
        </div>

        {messageItems.map((message) => (
          <div key={message.id} className={`flex ${message.senderId === currentUser?.uid ? 'justify-end' : 'justify-start'} group`}>
            <div className={`relative max-w-xs ${message.senderId === currentUser?.uid ? 'flex-row-reverse' : ''}`}>
              <div
                className={`px-4 py-2 rounded-2xl ${
                  message.senderId === currentUser?.uid
                    ? 'bg-gradient-to-r from-blue-500 to-purple-500 text-white'
                    : 'bg-gray-100 dark:bg-gray-700'
                }`}
                style={{ color: message.senderId === currentUser?.uid ? 'white' : 'var(--text-primary)' }}
              >
                {message.type === 'image' && message.message ? (
                  <div className="relative">
                    <img
                      src={message.message}
                      alt="chat attachment"
                      className="max-h-64 w-auto rounded-xl"
                      loading="lazy"
                    />
                  </div>
                ) : null}
                {message.type === 'video' && message.message ? (
                  <video
                    controls
                    preload="metadata"
                    className="max-h-64 w-full rounded-xl"
                    src={message.message}
                  />
                ) : null}
                {(message.type === 'image' || message.type === 'video') && !message.message ? (
                  <p className="text-sm opacity-70">[media unavailable]</p>
                ) : null}
                {message.type !== 'image' && message.type !== 'video' ? (
                  <p className="text-sm break-words">{String(message.message || '').trim() || '[empty message]'}</p>
                ) : null}
                <p className={`text-xs mt-1 ${message.senderId === currentUser?.uid ? 'text-white/70' : 'opacity-60'}`}>
                  {formatMessageTime(message.timestamp)}
                </p>
              </div>
              {message.senderId === currentUser?.uid && (
                <div className="flex items-center gap-1 ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  {(message.type === 'image' || message.type === 'video') && message.message && (
                    <button
                      onClick={() => handleDownloadMedia(message.message, message.type)}
                      className="p-1.5 hover:bg-blue-100 dark:hover:bg-blue-900 rounded-lg transition-colors"
                      title="Download"
                    >
                      <Download className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                    </button>
                  )}
                  <button
                    onClick={() => handleDeleteMessage(message.id)}
                    className="p-1.5 hover:bg-red-100 dark:hover:bg-red-900 rounded-lg transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSendMessage} className="p-4 border-t" style={{ borderColor: 'var(--border-color)' }}>
        <div className="flex items-center space-x-2">
          <input
            ref={mediaInputRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={handleMediaUpload}
          />
          <button
            type="button"
            onClick={handleMediaPick}
            disabled={loading || uploading}
            className="p-2 rounded-lg hover:bg-blue-100 transition-colors disabled:opacity-50"
          >
            <Paperclip className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
          </button>
          <div className="flex-1 relative">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={uploading ? 'Uploading media...' : 'Type a message...'}
              className="apple-input w-full pr-10"
              disabled={loading || uploading}
            />
            <button type="button" className="absolute right-3 top-1/2 transform -translate-y-1/2 p-1 rounded-md hover:bg-blue-100 transition-colors">
              <Smile className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
            </button>
          </div>
          <button
            type="submit"
            disabled={loading || uploading || !newMessage.trim()}
            className="p-2 bg-gradient-to-r from-blue-500 to-purple-500 text-white rounded-lg hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </motion.div>
  );
};

export default ChatWindow;