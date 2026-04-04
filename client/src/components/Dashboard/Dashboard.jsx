import React from 'react';
import { motion } from 'framer-motion';
import { Calendar, Clock, CheckCircle2, TrendingUp, Sparkles, Route, ShieldCheck, Timer } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useQueue } from '../../contexts/QueueContext.jsx';
import { formatISTDateTime } from '../../utils/istTime.js';

const toDateSafe = (value) => {
  if (!value) return null;
  if (value?.toDate) return value.toDate();
  if (value instanceof Date) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const Dashboard = () => {
  const { currentUser } = useAuth();
  const {
    userAppointments,
    ownerAppointments,
    acceptAppointment,
    declineAppointment,
    getQueueInsight,
    getAppointmentTimeline,
  } = useQueue();
  const isBusinessAccount = currentUser?.accountType === 'business';

  const upcomingAppointments = userAppointments.filter(
    (app) => ['pending', 'accepted', 'confirmed'].includes(app.status) && toDateSafe(app.appointmentDate) > new Date()
  );

  const incomingRequests = ownerAppointments.filter((appointment) => appointment.status === 'pending');
  const acceptedByOwner = ownerAppointments.filter((appointment) => appointment.status === 'accepted');
  const completedByOwner = ownerAppointments.filter((appointment) => appointment.status === 'completed');
  const notCompletedByOwner = ownerAppointments.filter((appointment) => appointment.status === 'not-completed');
  const businessAvgResponseMinutes = incomingRequests.length
    ? Math.round(
        incomingRequests.reduce((sum, appointment) => {
          const createdAt = toDateSafe(appointment.createdAt);
          if (!createdAt) return sum;
          return sum + Math.round((Date.now() - createdAt.getTime()) / (1000 * 60));
        }, 0) / incomingRequests.length
      )
    : 0;

  const stats = isBusinessAccount
    ? [
        { label: 'Total Requests', value: ownerAppointments.length, icon: Calendar, color: 'from-blue-500 to-blue-600' },
        { label: 'Pending Action', value: incomingRequests.length, icon: Clock, color: 'from-amber-500 to-amber-600' },
        { label: 'Accepted', value: acceptedByOwner.length, icon: TrendingUp, color: 'from-green-500 to-green-600' },
        { label: 'Completed', value: completedByOwner.length, icon: CheckCircle2, color: 'from-purple-500 to-purple-600' },
      ]
    : [
        { label: 'Total Appointments', value: userAppointments.length, icon: Calendar, color: 'from-blue-500 to-blue-600' },
        { label: 'Upcoming', value: upcomingAppointments.length, icon: Clock, color: 'from-green-500 to-green-600' },
        { label: 'Completed', value: userAppointments.filter((appointment) => appointment.status === 'completed').length, icon: CheckCircle2, color: 'from-purple-500 to-purple-600' },
        { label: 'Pending Approval', value: userAppointments.filter((appointment) => appointment.status === 'pending').length, icon: TrendingUp, color: 'from-orange-500 to-orange-600' },
      ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-8"
      >
        <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Welcome back, {currentUser?.displayName || 'User'}!</h1>
        <p style={{ color: 'var(--text-secondary)' }}>
          {isBusinessAccount
            ? 'Operate your queue with decision pressure, response speed, and outcomes in one place.'
            : 'Track confidence windows, queue movement, and leave-time recommendations for every booking.'}
        </p>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="bg-white/80 backdrop-blur-lg rounded-xl shadow-lg p-6 border border-gray-200/20"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">{stat.label}</p>
                  <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-lg bg-gradient-to-r ${stat.color}`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-8">
        {!isBusinessAccount && upcomingAppointments.length > 0 && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="bg-white/85 backdrop-blur-lg rounded-xl shadow-lg p-6 border border-blue-200/40"
          >
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-600" />
              Queue Confidence Engine
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcomingAppointments.slice(0, 2).map((appointment) => {
                const insight = getQueueInsight(appointment);
                return (
                  <div key={appointment.id} className="rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-cyan-50 p-4">
                    <p className="text-xs uppercase tracking-wide text-blue-700 font-semibold">{appointment.businessName || 'Business'}</p>
                    <p className="text-lg font-semibold text-gray-900 mt-1">{appointment.service}</p>
                    <p className="text-sm text-gray-600 mt-1">
                      ETA {insight.etaMinMinutes}-{insight.etaMaxMinutes} min
                    </p>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-lg bg-white p-2 border border-blue-100">
                        <p className="text-gray-500">Confidence</p>
                        <p className="font-semibold text-gray-900">{insight.confidence}%</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-blue-100">
                        <p className="text-gray-500">Ahead</p>
                        <p className="font-semibold text-gray-900">{insight.queueAhead}</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-blue-100">
                        <p className="text-gray-500">Service Avg</p>
                        <p className="font-semibold text-gray-900">{insight.avgServiceMinutes}m</p>
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-blue-800 font-medium">{insight.recommendedAction}</p>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="bg-white/80 backdrop-blur-lg rounded-xl shadow-lg p-6 border border-gray-200/20"
        >
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            {isBusinessAccount ? 'Incoming Booking Requests' : 'Upcoming Appointments'}
          </h2>
          <div className="space-y-4">
            {(isBusinessAccount ? incomingRequests : upcomingAppointments).length > 0 ? (
              (isBusinessAccount ? incomingRequests : upcomingAppointments).slice(0, 6).map((appointment) => (
                <div
                  key={appointment.id}
                  className="p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg border border-blue-200/20"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900">
                        {isBusinessAccount ? `Booked by ${appointment.userName || 'Customer'}` : 'Appointment'}
                      </h3>
                      <p className="text-sm text-gray-600 mb-2">{appointment.service}</p>
                      <div className="flex items-center space-x-4 text-sm text-gray-500">
                        <div className="flex items-center">
                          <Calendar className="w-4 h-4 mr-1" />
                          {formatISTDateTime(toDateSafe(appointment.appointmentDate), { month: 'short', day: '2-digit', year: 'numeric' })}
                        </div>
                        <div className="flex items-center">
                          <Clock className="w-4 h-4 mr-1" />
                          {formatISTDateTime(toDateSafe(appointment.appointmentDate), { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-xs font-medium capitalize">
                        {appointment.status}
                      </div>
                      <p className="text-xs text-gray-500 mt-1">{isBusinessAccount ? appointment.businessName : 'Scheduled'}</p>
                    </div>
                  </div>

                  {isBusinessAccount && appointment.status === 'pending' && (
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await acceptAppointment(appointment.id);
                            toast.success('Appointment accepted');
                          } catch (error) {
                            toast.error(error.message || 'Failed to accept appointment');
                          }
                        }}
                        className="apple-button"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await declineAppointment(appointment.id);
                            toast.success('Appointment declined');
                          } catch (error) {
                            toast.error(error.message || 'Failed to decline appointment');
                          }
                        }}
                        className="apple-button-secondary"
                      >
                        Decline
                      </button>
                    </div>
                  )}

                  {isBusinessAccount && appointment.notes && (
                    <p className="mt-3 text-sm text-gray-600">Notes: {appointment.notes}</p>
                  )}

                  {!isBusinessAccount && (
                    <p className="mt-3 text-xs font-medium text-blue-700 inline-flex items-center gap-1">
                      <Route className="w-3.5 h-3.5" />
                      {getQueueInsight(appointment).recommendedAction}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Calendar className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                <p>{isBusinessAccount ? 'No pending booking requests' : 'No upcoming appointments'}</p>
              </div>
            )}
          </div>
        </motion.div>

        {isBusinessAccount && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="bg-white/80 backdrop-blur-lg rounded-xl shadow-lg p-6 border border-gray-200/20"
          >
            <h2 className="text-xl font-bold text-gray-900 mb-4">Handled Bookings</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-gray-700">
              <div className="rounded-lg border border-gray-200 p-4 bg-green-50">
                <p className="font-semibold text-green-700">Completed</p>
                <p className="text-2xl font-bold mt-1">{completedByOwner.length}</p>
              </div>
              <div className="rounded-lg border border-gray-200 p-4 bg-red-50">
                <p className="font-semibold text-red-700">Not Completed</p>
                <p className="text-2xl font-bold mt-1">{notCompletedByOwner.length}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="rounded-lg border border-blue-200 p-4 bg-blue-50">
                <p className="font-semibold text-blue-700 inline-flex items-center gap-2">
                  <Timer className="w-4 h-4" />
                  Response Pressure
                </p>
                <p className="text-gray-700 mt-1">Avg waiting age in pending queue: {businessAvgResponseMinutes} min</p>
              </div>
              <div className="rounded-lg border border-emerald-200 p-4 bg-emerald-50">
                <p className="font-semibold text-emerald-700 inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" />
                  Reliability Snapshot
                </p>
                <p className="text-gray-700 mt-1">
                  {ownerAppointments.length > 0
                    ? `${Math.round((completedByOwner.length / ownerAppointments.length) * 100)}% completion rate`
                    : 'No historical requests yet'}
                </p>
              </div>
            </div>
          </motion.div>
        )}

        {!isBusinessAccount && upcomingAppointments.length > 0 && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
            className="bg-white/80 backdrop-blur-lg rounded-xl shadow-lg p-6 border border-gray-200/20"
          >
            <h2 className="text-xl font-bold text-gray-900 mb-4">Live Queue Storyline</h2>
            <div className="space-y-4">
              {upcomingAppointments.slice(0, 2).map((appointment) => {
                const timeline = getAppointmentTimeline(appointment);
                return (
                  <div key={appointment.id} className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                    <p className="font-semibold text-gray-900">{appointment.businessName || 'Business'}</p>
                    <p className="text-sm text-gray-600 mb-3">{appointment.service}</p>
                    <div className="space-y-2">
                      {timeline.map((event) => (
                        <div key={event.key} className="flex items-center gap-3 text-sm">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${event.done ? 'bg-green-500' : 'bg-gray-300'}`}
                          />
                          <span className={event.done ? 'text-gray-900 font-medium' : 'text-gray-500'}>{event.title}</span>
                          <span className="text-gray-400 ml-auto">
                            {event.at ? formatISTDateTime(event.at, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;