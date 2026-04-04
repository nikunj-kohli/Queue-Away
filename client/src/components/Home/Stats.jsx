import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Clock, Star, Calendar } from 'lucide-react';
import { fetchBusinesses } from '../../services/businessService.js';

const Stats = () => {
  const [businesses, setBusinesses] = useState([]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const payload = await fetchBusinesses();
        if (active) setBusinesses(payload);
      } catch (_error) {
        if (active) setBusinesses([]);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, []);

  const computedStats = useMemo(() => {
    const totalBusinesses = businesses.length;
    const totals = businesses.reduce(
      (acc, business) => {
        const metrics = business.metrics || {};
        acc.requests += Number(metrics.totalRequests) || 0;
        acc.response += Number(metrics.avgResponseMinutes) || 0;
        acc.reliability += Number(metrics.reliabilityScore) || 0;
        return acc;
      },
      { requests: 0, response: 0, reliability: 0 }
    );

    const avgResponse = totalBusinesses ? Math.round(totals.response / totalBusinesses) : 0;
    const avgReliability = totalBusinesses ? Math.round(totals.reliability / totalBusinesses) : 0;

    return [
      { icon: Users, number: String(totalBusinesses), label: 'Registered Businesses', color: 'from-blue-500 to-blue-600' },
      { icon: Calendar, number: String(totals.requests), label: 'Total Appointment Requests', color: 'from-orange-500 to-orange-600' },
      { icon: Clock, number: `${avgResponse} min`, label: 'Average Response Time', color: 'from-green-500 to-green-600' },
      { icon: Star, number: `${avgReliability}%`, label: 'Average Reliability Score', color: 'from-purple-500 to-purple-600' },
    ];
  }, [businesses]);

  return (
    <div className="py-20" style={{ background: 'var(--bg-secondary)' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          viewport={{ once: true }}
          className="text-center mb-16"
        >
          <h2 className="text-3xl md:text-4xl font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Live Platform Snapshot</h2>
          <p className="text-xl max-w-2xl mx-auto" style={{ color: 'var(--text-secondary)' }}>
            These numbers are generated from current backend data. No inflated claims.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {computedStats.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: index * 0.1 }}
                viewport={{ once: true }}
                className="text-center rounded-xl p-6 border"
                style={{ background: 'var(--glass-bg)', borderColor: 'var(--glass-border)' }}
              >
                <div className={`inline-flex p-4 rounded-xl bg-gradient-to-r ${stat.color} mb-4`}>
                  <Icon className="w-8 h-8 text-white" />
                </div>
                <div className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>{stat.number}</div>
                <div style={{ color: 'var(--text-secondary)' }}>{stat.label}</div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Stats;