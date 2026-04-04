import { useEffect, useState } from 'react';
import { notificationService } from '../services/notificationService.js';

export const useNotifications = () => {
  const [token, setToken] = useState(null);
  const [permission, setPermission] = useState('default');

  useEffect(() => {
    setPermission(Notification.permission);
    notificationService.setupMessageListener();

    if (Notification.permission === 'granted') {
      notificationService.getToken().then(setToken);
    }

    const storedToken = localStorage.getItem('fcmToken');
    if (storedToken) {
      setToken(storedToken);
    }
  }, []);

  const requestPermission = async () => {
    const newToken = await notificationService.requestPermission();
    setToken(newToken);
    setPermission(Notification.permission);
    return newToken;
  };

  return {
    token,
    permission,
    requestPermission,
  };
};