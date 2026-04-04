import React from 'react';
import { motion } from 'framer-motion';
import { Search, Calendar, Clock, CheckCircle } from 'lucide-react';

const HowItWorks = () => {
  const steps = [
    { icon: Search, title: 'Open the App', description: 'Sign in and access your dashboard quickly', color: 'from-blue-500 to-blue-600' },
    { icon: Calendar, title: 'Manage Account', description: 'Keep your profile, messages, and bookings in one place', color: 'from-green-500 to-green-600' },
    { icon: Clock, title: 'Stay Updated', description: 'See current status updates and appointments', color: 'from-purple-500 to-purple-600' },
    { icon: CheckCircle, title: 'Use It Seamlessly', description: 'A simpler experience with less clutter and faster navigation', color: 'from-orange-500 to-orange-600' },
  ];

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
          <h2 className="text-3xl md:text-4xl font-bold mb-4" style={{ color: 'var(--text-primary)' }}>How It Works</h2>
          <p className="text-xl max-w-2xl mx-auto" style={{ color: 'var(--text-secondary)' }}>
            Getting started is simple. Follow these easy steps to revolutionize your service booking experience.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: index * 0.1 }}
                viewport={{ once: true }}
                className="relative"
              >
                <div
                  className="rounded-xl p-8 border hover:shadow-lg transition-all duration-200"
                  style={{ background: 'var(--glass-bg)', borderColor: 'var(--glass-border)' }}
                >
                  <div className={`inline-flex p-4 rounded-xl bg-gradient-to-r ${step.color} mb-6`}>
                    <Icon className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-xl font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>{step.title}</h3>
                  <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{step.description}</p>
                </div>

                {index < steps.length - 1 && (
                  <div
                    className="hidden lg:block absolute top-1/2 -right-4 w-8 h-px"
                    style={{
                      background:
                        'linear-gradient(90deg, color-mix(in srgb, var(--text-tertiary) 50%, transparent), transparent)',
                    }}
                  ></div>
                )}

                <div className="absolute -top-3 -left-3 w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center text-white font-bold text-sm">
                  {index + 1}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default HowItWorks;