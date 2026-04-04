import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, User, Mail, Phone, MapPin, Edit2, Save, X, Bell, Shield, Calendar, Star, Award, Clock, Settings, Store, Building2, Globe, BadgeCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useNotifications } from '../../hooks/useNotifications.js';
import { useQueue } from '../../contexts/QueueContext.jsx';
import toast from 'react-hot-toast';
import { fetchMyProfile, saveMyProfile } from '../../services/profileService.js';
import { formatISTDateTime } from '../../utils/istTime.js';

const ProfilePage = () => {
  const { currentUser, accessToken, refreshProfile } = useAuth();
  const { permission, requestPermission } = useNotifications();
  const { userAppointments, getUserNotifications } = useQueue();
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const fileInputRef = useRef(null);

  useEffect(() => {
    let isMounted = true;

    const loadProfile = async () => {
      if (!accessToken) return;

      setLoading(true);
      try {
        const profile = await fetchMyProfile(accessToken);
        if (!isMounted) return;

        setProfileData({
          ...profile,
          preferences: {
            notifications: permission === 'granted',
            emailUpdates: true,
            smsUpdates: false,
            language: 'en',
            theme: 'auto',
            ...(profile.preferences || {}),
          },
        });
      } catch (error) {
        console.error('Failed to load profile:', error);
        toast.error(error.message || 'Failed to load profile');
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, [accessToken, permission]);

  const [profileData, setProfileData] = useState({
    displayName: currentUser?.displayName || '',
    email: currentUser?.email || '',
    accountType: currentUser?.accountType || 'customer',
    phone: currentUser?.phone || '',
    address: currentUser?.address || '',
    bio: currentUser?.bio || '',
    dateOfBirth: currentUser?.dateOfBirth || '',
    avatarUrl: currentUser?.photoURL || '',
    businessName: currentUser?.businessName || '',
    businessType: currentUser?.businessType || '',
    businessDescription: currentUser?.businessDescription || '',
    businessPhone: currentUser?.businessPhone || '',
    businessAddress: currentUser?.businessAddress || '',
    businessWebsite: currentUser?.businessWebsite || '',
    businessRegistrationNumber: currentUser?.businessRegistrationNumber || '',
    preferences: currentUser?.preferences || {
      notifications: permission === 'granted',
      emailUpdates: true,
      smsUpdates: false,
      language: 'en',
      theme: 'auto',
    },
  });

  useEffect(() => {
    setProfileData({
      displayName: currentUser?.displayName || '',
      email: currentUser?.email || '',
      accountType: currentUser?.accountType || 'customer',
      phone: currentUser?.phone || '',
      address: currentUser?.address || '',
      bio: currentUser?.bio || '',
      dateOfBirth: currentUser?.dateOfBirth || '',
      avatarUrl: currentUser?.photoURL || '',
      businessName: currentUser?.businessName || '',
      businessType: currentUser?.businessType || '',
      businessDescription: currentUser?.businessDescription || '',
      businessPhone: currentUser?.businessPhone || '',
      businessAddress: currentUser?.businessAddress || '',
      businessWebsite: currentUser?.businessWebsite || '',
      businessRegistrationNumber: currentUser?.businessRegistrationNumber || '',
      preferences: currentUser?.preferences || {
        notifications: permission === 'granted',
        emailUpdates: true,
        smsUpdates: false,
        language: 'en',
        theme: 'auto',
      },
    });
  }, [currentUser, permission]);

  const stats = [
    { label: 'Total Appointments', value: userAppointments.length, icon: Calendar, color: 'from-blue-500 to-blue-600' },
    { label: 'Completed', value: userAppointments.filter((item) => item.status === 'completed').length, icon: Award, color: 'from-green-500 to-green-600' },
    { label: 'Average Rating', value: '4.8', icon: Star, color: 'from-yellow-500 to-yellow-600' },
    { label: 'Time Saved', value: `${userAppointments.length * 25}m`, icon: Clock, color: 'from-purple-500 to-purple-600' },
  ];

  const isBusinessAccount = profileData.accountType === 'business';
  const queueNotifications = useMemo(() => getUserNotifications(), [getUserNotifications, userAppointments, currentUser?.uid]);

  const handleAvatarUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const nextProfile = { ...profileData, avatarUrl: String(reader.result || '') };
        setProfileData(nextProfile);
        if (accessToken) {
          saveMyProfile(accessToken, nextProfile).catch((error) => {
            console.error('Failed to save avatar:', error);
          });
        }
        toast.success('Profile picture updated!');
        setLoading(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Avatar upload error:', error);
      setLoading(false);
    }
  };

  const handleSaveProfile = async () => {
    setLoading(true);
    try {
      if (accessToken) {
        const savedProfile = await saveMyProfile(accessToken, profileData);
        setProfileData(savedProfile);
        await refreshProfile();
      }
      setEditing(false);
      toast.success('Profile updated!');
    } finally {
      setLoading(false);
    }
  };

  const handleNotificationToggle = async () => {
    if (permission === 'granted') {
      const nextProfile = {
        ...profileData,
        preferences: { ...profileData.preferences, notifications: false },
      };
      setProfileData(nextProfile);
      if (accessToken) {
        saveMyProfile(accessToken, nextProfile).catch((error) => {
          console.error('Failed to save notification preference:', error);
        });
      }
      toast.success('Notifications disabled');
      return;
    }

    const token = await requestPermission();
    if (token) {
      const nextProfile = {
        ...profileData,
        preferences: { ...profileData.preferences, notifications: true },
      };
      setProfileData(nextProfile);
      if (accessToken) {
        saveMyProfile(accessToken, nextProfile).catch((error) => {
          console.error('Failed to save notification preference:', error);
        });
      }
    }
  };

  const handleBusinessAccountToggle = async (accountType) => {
    const nextProfile = {
      ...profileData,
      accountType,
    };

    setProfileData(nextProfile);

    if (accessToken) {
      saveMyProfile(accessToken, nextProfile).catch((error) => {
        console.error('Failed to update account type:', error);
      });
    }

    toast.success(accountType === 'business' ? 'Business account enabled' : 'Switched to customer account');
  };

  const avatarText = profileData.displayName?.trim().charAt(0)?.toUpperCase() || 'U';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="apple-glass-card overflow-hidden">
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-6">
              <div className="relative">
                <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center overflow-hidden">
                  {profileData.avatarUrl ? <img src={profileData.avatarUrl} alt="Profile" className="w-full h-full object-cover" /> : <span className="text-4xl font-bold text-gray-400">{avatarText}</span>}
                </div>
                <button onClick={() => fileInputRef.current?.click()} className="absolute bottom-0 right-0 bg-white rounded-full p-2 shadow-lg hover:shadow-xl transition-shadow" disabled={loading}>
                  <Camera className="w-4 h-4 text-gray-600" />
                </button>
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
              </div>
              <div className="text-white">
                <h1 className="text-2xl font-bold">{profileData.displayName || 'User Profile'}</h1>
                <p className="text-white/80">{profileData.email}</p>
                <div className="flex items-center space-x-4 mt-2">
                  <span className="text-sm bg-white/20 px-2 py-1 rounded-full">Member since {new Date(currentUser?.metadata.creationTime || Date.now()).getFullYear()}</span>
                  {permission === 'granted' && <span className="text-sm bg-green-500/20 px-2 py-1 rounded-full flex items-center"><Bell className="w-3 h-3 mr-1" />Notifications On</span>}
                </div>
              </div>
            </div>
            {activeTab === 'profile' && (
              <button onClick={() => (editing ? setEditing(false) : setEditing(true))} className="bg-white/20 backdrop-blur-lg text-white px-4 py-2 rounded-lg hover:bg-white/30 transition-colors flex items-center space-x-2">
                {editing ? <X className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
                <span>{editing ? 'Cancel' : 'Edit Profile'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="border-b" style={{ borderColor: 'var(--border-color)' }}>
          <nav className="flex space-x-8 px-6 overflow-x-auto">
            {[
              ['overview', 'Overview', User],
              ['profile', 'Profile', Edit2],
              ['business', 'Business', Store],
              ['notifications', 'Notifications', Bell],
              ['privacy', 'Privacy', Shield],
              ['preferences', 'Preferences', Settings],
            ].map(([id, label, Icon]) => (
              <button key={id} onClick={() => setActiveTab(id)} className={`flex items-center space-x-2 py-4 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${activeTab === id ? 'border-blue-500' : 'border-transparent hover:text-blue-600'}`} style={{ color: activeTab === id ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>
                {React.createElement(Icon, { className: 'w-4 h-4' })}
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="p-6">
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {stats.map((stat, index) => {
                  const Icon = stat.icon;
                  return (
                    <motion.div key={stat.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.1 }} className="apple-glass-card p-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className={`p-3 rounded-xl bg-gradient-to-r ${stat.color}`}><Icon className="w-6 h-6 text-white" /></div>
                      </div>
                      <div className="text-2xl font-bold mb-1" style={{ color: 'var(--text-primary)' }}>{stat.value}</div>
                      <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>{stat.label}</div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Account Type</label>
                  <select
                    value={profileData.accountType}
                    onChange={(e) => setProfileData({ ...profileData, accountType: e.target.value })}
                    disabled={!editing}
                    className="apple-input w-full"
                  >
                    <option value="customer">Customer</option>
                    <option value="business">Business Owner</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5" style={{ color: 'var(--text-tertiary)' }} />
                    <input type="text" value={profileData.displayName} onChange={(e) => setProfileData({ ...profileData, displayName: e.target.value })} disabled={!editing} className="apple-input w-full pl-10" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5" style={{ color: 'var(--text-tertiary)' }} />
                    <input type="email" value={profileData.email} disabled className="apple-input w-full pl-10 opacity-60" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Phone Number</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5" style={{ color: 'var(--text-tertiary)' }} />
                    <input type="tel" value={profileData.phone} onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })} disabled={!editing} className="apple-input w-full pl-10" placeholder="Enter your phone number" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Date of Birth</label>
                  <input type="date" value={profileData.dateOfBirth} onChange={(e) => setProfileData({ ...profileData, dateOfBirth: e.target.value })} disabled={!editing} className="apple-input w-full" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Address</label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5" style={{ color: 'var(--text-tertiary)' }} />
                    <input type="text" value={profileData.address} onChange={(e) => setProfileData({ ...profileData, address: e.target.value })} disabled={!editing} className="apple-input w-full pl-10" placeholder="Enter your address" />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Bio</label>
                <textarea value={profileData.bio} onChange={(e) => setProfileData({ ...profileData, bio: e.target.value })} disabled={!editing} className="apple-input w-full" rows={4} placeholder="Tell us about yourself..." />
              </div>

              {!isBusinessAccount && (
                <div className="apple-glass-card p-6 border border-dashed" style={{ borderColor: 'var(--border-color)' }}>
                  <div className="flex items-start space-x-4">
                    <div className="p-3 rounded-xl bg-gradient-to-r from-blue-500 to-purple-500">
                      <Store className="w-6 h-6 text-white" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>Register your business</h3>
                      <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
                        Enable a business profile so customers can find your service, message you, and book appointments.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleBusinessAccountToggle('business')}
                        className="apple-button mt-4 inline-flex items-center space-x-2"
                      >
                        <Building2 className="w-4 h-4" />
                        <span>Become a business owner</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'business' && (
            <div className="space-y-6">
              <div className="apple-glass-card p-6">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>Business registration</h3>
                    <p style={{ color: 'var(--text-secondary)' }}>
                      Register the business that will appear to customers in the app.
                    </p>
                  </div>
                  <div className="flex items-center space-x-2 rounded-full px-3 py-1 text-sm" style={{ background: 'rgba(59,130,246,0.12)', color: 'var(--accent-primary)' }}>
                    <BadgeCheck className="w-4 h-4" />
                    <span>{isBusinessAccount ? 'Business account active' : 'Customer account'}</span>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Business Name</label>
                    <input
                      type="text"
                      value={profileData.businessName}
                      onChange={(e) => setProfileData({ ...profileData, businessName: e.target.value })}
                      disabled={!editing}
                      className="apple-input w-full"
                      placeholder="Your business name"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Business Type</label>
                    <input
                      type="text"
                      value={profileData.businessType}
                      onChange={(e) => setProfileData({ ...profileData, businessType: e.target.value })}
                      disabled={!editing}
                      className="apple-input w-full"
                      placeholder="Salon, spa, barber, clinic, etc."
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Business Phone</label>
                    <input
                      type="tel"
                      value={profileData.businessPhone}
                      onChange={(e) => setProfileData({ ...profileData, businessPhone: e.target.value })}
                      disabled={!editing}
                      className="apple-input w-full"
                      placeholder="Business contact number"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Business Website</label>
                    <input
                      type="text"
                      value={profileData.businessWebsite}
                      onChange={(e) => setProfileData({ ...profileData, businessWebsite: e.target.value })}
                      disabled={!editing}
                      className="apple-input w-full"
                      placeholder="Website or social link"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Business Address</label>
                    <input
                      type="text"
                      value={profileData.businessAddress}
                      onChange={(e) => setProfileData({ ...profileData, businessAddress: e.target.value })}
                      disabled={!editing}
                      className="apple-input w-full"
                      placeholder="Business location"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Business Description</label>
                    <textarea
                      value={profileData.businessDescription}
                      onChange={(e) => setProfileData({ ...profileData, businessDescription: e.target.value })}
                      disabled={!editing}
                      className="apple-input w-full"
                      rows={4}
                      placeholder="Tell people what your business offers"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Registration Number</label>
                    <input
                      type="text"
                      value={profileData.businessRegistrationNumber}
                      onChange={(e) => setProfileData({ ...profileData, businessRegistrationNumber: e.target.value })}
                      disabled={!editing}
                      className="apple-input w-full"
                      placeholder="Optional"
                    />
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between gap-4 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleBusinessAccountToggle(isBusinessAccount ? 'customer' : 'business')}
                    className="apple-button-secondary"
                  >
                    {isBusinessAccount ? 'Switch to customer account' : 'Activate business account'}
                  </button>
                  <div className="flex items-center space-x-2 text-sm" style={{ color: 'var(--text-tertiary)' }}>
                    <Globe className="w-4 h-4" />
                    <span>Business profiles can later be connected to queues, bookings, and public listings.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-6">
              <div className="apple-glass-card p-6">
                <h3 className="text-lg font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>Push Notifications</h3>
                <button onClick={handleNotificationToggle} className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${profileData.preferences.notifications ? 'bg-gradient-to-r from-blue-500 to-purple-500' : 'bg-gray-300'}`}>
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${profileData.preferences.notifications ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>

              <div className="apple-glass-card p-6">
                <h3 className="text-lg font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>Notification Section</h3>
                {queueNotifications.length > 0 ? (
                  <div className="space-y-3">
                    {queueNotifications.map((item) => (
                      <div key={item.id} className="rounded-lg border px-4 py-3" style={{ borderColor: 'var(--border-color)', background: 'var(--bg-secondary)' }}>
                        <div className="flex items-center justify-between gap-3">
                          <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{item.title}</p>
                          <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>{formatISTDateTime(item.at, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>{item.message}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: 'var(--text-secondary)' }}>No booking updates yet.</p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'privacy' && <div className="apple-glass-card p-6">Privacy settings are handled locally in this rebuild.</div>}
          {activeTab === 'preferences' && <div className="apple-glass-card p-6">Preferences are handled locally in this rebuild.</div>}

          {editing && (activeTab === 'profile' || activeTab === 'business') && (
            <div className="mt-6 flex justify-end">
              <motion.button onClick={handleSaveProfile} disabled={loading} className="apple-button flex items-center space-x-2" whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Save className="w-4 h-4" />
                <span>{loading ? 'Saving...' : 'Save Changes'}</span>
              </motion.button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default ProfilePage;