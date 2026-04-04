import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Store, MapPin, Phone, Globe, BadgeCheck, RefreshCw, Users, CalendarDays, MessageCircle, Sparkles, Search, Gauge, Star, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import toast from 'react-hot-toast';
import { fetchBusinesses } from '../../services/businessService.js';
import BookingModal from './BookingModal.jsx';

const BusinessDirectory = () => {
  const { currentUser } = useAuth();
  const isBusinessAccount = currentUser?.accountType === 'business';
  const navigate = useNavigate();
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [intent, setIntent] = useState('all');
  const [sortBy, setSortBy] = useState('relevance');

  const loadBusinesses = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    else setRefreshing(true);

    try {
      const nextBusinesses = await fetchBusinesses();
      setBusinesses(nextBusinesses);
    } catch (error) {
      toast.error(error.message || 'Failed to load businesses');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleContactBusiness = (business) => {
    navigate(
      `/messages?businessId=${encodeURIComponent(business.ownerId)}&businessName=${encodeURIComponent(business.name)}`
    );
  };

  const handleBookBusiness = (business) => {
    if (isBusinessAccount) {
      toast.error('Business accounts cannot book appointments');
      return;
    }

    setSelectedBusiness(business);
  };

  useEffect(() => {
    loadBusinesses();
  }, []);

  const enrichedBusinesses = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    const withMatchScore = businesses.map((business) => {
      const metrics = business.metrics || {};
      const searchableText = [business.name, business.businessType, business.description, business.address]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const textMatch = normalizedSearch ? (searchableText.includes(normalizedSearch) ? 20 : -20) : 0;
      const reliability = metrics.reliabilityScore || 60;
      const response = metrics.avgResponseMinutes || 30;
      const rating = metrics.avgRating || 0;

      const intentBonus =
        intent === 'fast-response'
          ? Math.max(0, 40 - response)
          : intent === 'top-rated'
          ? rating * 10
          : intent === 'reliable'
          ? reliability * 0.6
          : 0;

      return {
        ...business,
        _score: reliability * 0.5 + Math.max(0, 50 - response) * 0.3 + rating * 8 + textMatch + intentBonus,
      };
    });

    let filtered = withMatchScore;

    if (intent === 'fast-response') {
      filtered = filtered.filter((business) => (business.metrics?.avgResponseMinutes || 999) <= 30);
    }
    if (intent === 'reliable') {
      filtered = filtered.filter((business) => (business.metrics?.reliabilityScore || 0) >= 75);
    }
    if (intent === 'top-rated') {
      filtered = filtered.filter((business) => (business.metrics?.avgRating || 0) >= 4);
    }

    if (normalizedSearch) {
      filtered = filtered.filter((business) => {
        const searchableText = [business.name, business.businessType, business.description, business.address]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return searchableText.includes(normalizedSearch);
      });
    }

    return [...filtered].sort((a, b) => {
      if (sortBy === 'response') {
        return (a.metrics?.avgResponseMinutes || 999) - (b.metrics?.avgResponseMinutes || 999);
      }
      if (sortBy === 'rating') {
        return (b.metrics?.avgRating || 0) - (a.metrics?.avgRating || 0);
      }
      if (sortBy === 'reliability') {
        return (b.metrics?.reliabilityScore || 0) - (a.metrics?.reliabilityScore || 0);
      }
      return b._score - a._score;
    });
  }, [businesses, intent, searchTerm, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
      >
        <div>
          <div className="inline-flex items-center space-x-2 rounded-full px-3 py-1 text-sm mb-4" style={{ background: 'rgba(59,130,246,0.12)', color: 'var(--accent-primary)' }}>
            <Store className="w-4 h-4" />
            <span>Business Directory</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Registered businesses
          </h1>
          <p className="mt-2 text-lg" style={{ color: 'var(--text-secondary)' }}>
            Browse businesses that have registered on Queue Away and connect with them directly.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'All Businesses' },
              { id: 'fast-response', label: 'Quick Response' },
              { id: 'reliable', label: 'Most Reliable' },
              { id: 'top-rated', label: 'Top Rated' },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setIntent(option.id)}
                className={`rounded-full px-3 py-1 text-sm border transition-all ${
                  intent === option.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white/70 border-blue-100 text-blue-700'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadBusinesses(false)}
          className="apple-button-secondary inline-flex items-center space-x-2 self-start md:self-auto"
          disabled={refreshing}
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </motion.div>

      <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-tertiary)' }} />
          <input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Search by name, service type, area"
            className="apple-input w-full pl-10"
          />
        </div>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="apple-input">
          <option value="relevance">Sort by relevance</option>
          <option value="reliability">Sort by reliability</option>
          <option value="response">Sort by response time</option>
          <option value="rating">Sort by rating</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="apple-glass-card p-6 animate-pulse">
              <div className="h-10 w-10 rounded-xl bg-gray-200 mb-4" />
              <div className="h-5 w-3/4 rounded bg-gray-200 mb-3" />
              <div className="h-4 w-1/2 rounded bg-gray-200 mb-2" />
              <div className="h-4 w-full rounded bg-gray-200 mb-2" />
              <div className="h-4 w-5/6 rounded bg-gray-200" />
            </div>
          ))}
        </div>
      ) : enrichedBusinesses.length === 0 ? (
        <div className="apple-glass-card p-10 text-center">
          <Users className="w-14 h-14 mx-auto mb-4" style={{ color: 'var(--text-tertiary)' }} />
          <h2 className="text-2xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            No businesses yet
          </h2>
          <p className="mt-2" style={{ color: 'var(--text-secondary)' }}>
            Business owners who register will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {enrichedBusinesses.map((business, index) => (
            <motion.div
              key={business.email}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="apple-glass-card p-6 h-full flex flex-col"
            >
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="flex items-center space-x-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-r from-blue-500 to-purple-500 flex items-center justify-center overflow-hidden">
                    {business.avatarUrl ? (
                      <img src={business.avatarUrl} alt={business.name} className="w-full h-full object-cover" />
                    ) : (
                      <Store className="w-7 h-7 text-white" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {business.name}
                    </h3>
                    <p className="text-sm capitalize" style={{ color: 'var(--text-secondary)' }}>
                      {business.businessType || 'Business'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-2 rounded-full px-3 py-1 text-xs font-medium" style={{ background: 'rgba(34,197,94,0.12)', color: '#16a34a' }}>
                  <BadgeCheck className="w-3 h-3" />
                  <span>Verified account</span>
                </div>
              </div>

              <p className="text-sm leading-6 mb-5 flex-1" style={{ color: 'var(--text-secondary)' }}>
                {business.description || 'Business description not added yet.'}
              </p>

              <div className="grid grid-cols-3 gap-2 mb-4 text-xs">
                <div className="rounded-lg border border-blue-100 bg-blue-50 p-2">
                  <p className="text-blue-700 inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> Trust</p>
                  <p className="font-semibold text-gray-900">{business.metrics?.reliabilityScore || 60}%</p>
                </div>
                <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-2">
                  <p className="text-emerald-700 inline-flex items-center gap-1"><Gauge className="w-3.5 h-3.5" /> Response</p>
                  <p className="font-semibold text-gray-900">{business.metrics?.avgResponseMinutes || 0}m</p>
                </div>
                <div className="rounded-lg border border-amber-100 bg-amber-50 p-2">
                  <p className="text-amber-700 inline-flex items-center gap-1"><Star className="w-3.5 h-3.5" /> Rating</p>
                  <p className="font-semibold text-gray-900">{business.metrics?.avgRating || 0}</p>
                </div>
              </div>

              <div className="space-y-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
                {business.address && (
                  <div className="flex items-start space-x-3">
                    <MapPin className="w-4 h-4 mt-0.5" />
                    <span>{business.address}</span>
                  </div>
                )}
                {business.phone && (
                  <div className="flex items-center space-x-3">
                    <Phone className="w-4 h-4" />
                    <span>{business.phone}</span>
                  </div>
                )}
                {business.website && (
                  <div className="flex items-center space-x-3">
                    <Globe className="w-4 h-4" />
                    <span className="truncate">{business.website}</span>
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t space-y-3" style={{ borderColor: 'var(--border-color)' }}>
                <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-800 inline-flex items-center gap-2 w-full">
                  <Sparkles className="w-4 h-4" />
                  {business.metrics?.avgResponseMinutes <= 15
                    ? 'Usually responds very fast. Great for urgent bookings.'
                    : business.metrics?.reliabilityScore >= 80
                    ? 'High reliability profile with consistent completions.'
                    : 'Growing profile. Message them to confirm details quickly.'}
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
                      Owner
                    </p>
                    <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                      {business.ownerName}
                    </p>
                  </div>
                  {currentUser?.uid === business.ownerId ? (
                    <span className="text-sm font-medium px-4 py-2 rounded-full" style={{ background: 'rgba(59,130,246,0.12)', color: 'var(--accent-primary)' }}>
                      Your business
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleContactBusiness(business)}
                      className="apple-button-secondary px-4 py-2 text-sm inline-flex items-center space-x-2"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Message</span>
                    </button>
                  )}
                </div>

                {currentUser?.uid !== business.ownerId && !isBusinessAccount && (
                  <button
                    type="button"
                    onClick={() => handleBookBusiness(business)}
                    className="apple-button w-full inline-flex items-center justify-center space-x-2"
                  >
                    <CalendarDays className="w-4 h-4" />
                    <span>Book Appointment</span>
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {selectedBusiness && (
        <BookingModal
          business={selectedBusiness}
          onClose={() => setSelectedBusiness(null)}
          onBooked={() => {
            setSelectedBusiness(null);
            navigate('/dashboard');
          }}
        />
      )}
    </div>
  );
};

export default BusinessDirectory;
