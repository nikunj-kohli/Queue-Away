const PROFILE_PREFIX = 'queue-away-profile:';

export const getProfileKey = (email) => `${PROFILE_PREFIX}${String(email || '').toLowerCase()}`;

export const readStoredProfile = (email) => {
  if (!email) return null;

  const rawValue = localStorage.getItem(getProfileKey(email));
  if (!rawValue) return null;

  try {
    return JSON.parse(rawValue);
  } catch {
    return null;
  }
};

export const saveStoredProfile = (email, profile) => {
  if (!email) return;
  localStorage.setItem(getProfileKey(email), JSON.stringify(profile));
};

export const buildDefaultProfile = (authUser) => ({
  displayName:
    authUser.user_metadata?.display_name ||
    authUser.user_metadata?.full_name ||
    authUser.user_metadata?.name ||
    authUser.email ||
    '',
  email: authUser.email || '',
  phone: authUser.user_metadata?.phone || '',
  address: '',
  bio: '',
  dateOfBirth: '',
  avatarUrl:
    authUser.user_metadata?.avatar_url ||
    authUser.user_metadata?.picture ||
    '',
  preferences: {
    notifications: false,
    emailUpdates: true,
    smsUpdates: false,
    language: 'en',
    theme: 'auto',
  },
});

export const getMergedProfile = (authUser) => {
  if (!authUser?.email) return null;

  const existingProfile = readStoredProfile(authUser.email);
  const defaultProfile = buildDefaultProfile(authUser);

  return {
    ...defaultProfile,
    ...existingProfile,
    email: authUser.email,
    displayName:
      existingProfile?.displayName ||
      authUser.user_metadata?.display_name ||
      authUser.user_metadata?.full_name ||
      authUser.user_metadata?.name ||
      authUser.email ||
      '',
    avatarUrl:
      existingProfile?.avatarUrl ||
      authUser.user_metadata?.avatar_url ||
      authUser.user_metadata?.picture ||
      '',
  };
};

export const persistMergedProfile = (authUser, overrides = {}) => {
  if (!authUser?.email) return null;

  const mergedProfile = {
    ...getMergedProfile(authUser),
    ...overrides,
    email: authUser.email,
  };

  saveStoredProfile(authUser.email, mergedProfile);
  return mergedProfile;
};