import React, { createContext, useContext, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabaseClient.js';
import { fetchMyProfile, saveMyProfile } from '../services/profileService.js';

const AuthContext = createContext(undefined);

const mapSupabaseUser = (authUser) => {
  if (!authUser) return null;

  return {
    uid: authUser.id,
    email: authUser.email || '',
    accountType: authUser.user_metadata?.account_type || 'customer',
    displayName:
      authUser.user_metadata?.display_name ||
      authUser.user_metadata?.full_name ||
      authUser.user_metadata?.name ||
      authUser.email || '',
    photoURL:
      authUser.user_metadata?.avatar_url ||
      authUser.user_metadata?.picture ||
      '',
    metadata: {
      creationTime: authUser.created_at || new Date().toISOString(),
    },
  };
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const syncProfile = async (nextSession) => {
    const authUser = nextSession?.user || null;

    if (!authUser) {
      setSession(null);
      setCurrentUser(null);
      setLoading(false);
      return null;
    }

    setSession(nextSession);

    try {
      const profile = await fetchMyProfile(nextSession.access_token);
      const mergedUser = {
        uid: authUser.id,
        email: profile.email || authUser.email || '',
        accountType: profile.accountType || 'customer',
        displayName: profile.displayName || authUser.email || '',
        photoURL: profile.avatarUrl || '',
        phone: profile.phone || '',
        address: profile.address || '',
        bio: profile.bio || '',
        dateOfBirth: profile.dateOfBirth || '',
        businessName: profile.businessName || '',
        businessType: profile.businessType || '',
        businessDescription: profile.businessDescription || '',
        businessPhone: profile.businessPhone || '',
        businessAddress: profile.businessAddress || '',
        businessWebsite: profile.businessWebsite || '',
        businessRegistrationNumber: profile.businessRegistrationNumber || '',
        preferences: profile.preferences || {},
        metadata: {
          creationTime: profile.metadata?.creationTime || authUser.created_at || new Date().toISOString(),
        },
      };

      setCurrentUser(mergedUser);
      setLoading(false);
      return mergedUser;
    } catch (error) {
      const fallbackUser = mapSupabaseUser(authUser);
      setCurrentUser(fallbackUser);
      setLoading(false);
      throw error;
    }
  };

  useEffect(() => {
    let isMounted = true;

    const initializeAuth = async () => {
      const { data } = await supabase.auth.getSession();

      if (!isMounted) return;

      try {
        await syncProfile(data.session || null);
      } catch (error) {
        toast.error(error.message || 'Failed to load profile');
      }
    };

    initializeAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      syncProfile(nextSession || null).catch((error) => {
        toast.error(error.message || 'Failed to load profile');
      });
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      toast.error(error.message || 'Failed to login');
      throw error;
    }

    if (data.session) {
      await syncProfile(data.session);
    }

    toast.success('Successfully logged in!');
  };

  const signup = async (email, password, name, accountType = 'customer', businessProfile = {}) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: name,
          account_type: accountType,
          business_name: businessProfile.businessName || '',
          business_type: businessProfile.businessType || '',
          business_description: businessProfile.businessDescription || '',
          business_phone: businessProfile.businessPhone || '',
          business_address: businessProfile.businessAddress || '',
          business_website: businessProfile.businessWebsite || '',
          business_registration_number: businessProfile.businessRegistrationNumber || '',
        },
      },
    });

    if (error) {
      toast.error(error.message || 'Failed to create account');
      throw error;
    }

    if (data.user && data.session) {
      await syncProfile(data.session);

      if (accountType === 'business') {
        await saveMyProfile(data.session.access_token, {
          displayName: name,
          accountType,
          ...businessProfile,
        });

        await syncProfile(data.session);
      }
    }

    toast.success(data.session ? 'Account created successfully!' : 'Check your email to confirm your account.');
    return Boolean(data.session);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    toast.success('Successfully logged out!');
  };

  const googleLogin = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) {
      toast.error(error.message || 'Failed to login with Google');
      throw error;
    }

    toast.loading('Redirecting to Google...', { duration: 1500 });
  };

  const value = {
    currentUser,
    session,
    accessToken: session?.access_token || null,
    refreshProfile: () => (session ? syncProfile(session) : Promise.resolve(null)),
    login,
    signup,
    logout,
    googleLogin,
    loading,
  };

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
};