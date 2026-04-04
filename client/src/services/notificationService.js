import toast from 'react-hot-toast';

class NotificationService {
  async requestPermission() {
    try {
      if (!('Notification' in window)) {
        toast.error('Notifications are not supported in this browser');
        return null;
      }

      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        const token = `local-notification-${crypto.randomUUID()}`;
        localStorage.setItem('queue-away-notification-token', token);
        toast.success('Notifications enabled!');
        return token;
      }

      toast.error('Notification permission denied');
      return null;
    } catch (error) {
      console.error('Notification error:', error);
      return null;
    }
  }

  async getToken() {
    return localStorage.getItem('queue-away-notification-token');
  }

  setupMessageListener() {
    return undefined;
  }

  async sendQueueUpdateNotification(_userId, message) {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Queue Update', {
        body: message,
        icon: '/vite.svg',
      });
    }
  }
}

export const notificationService = new NotificationService();