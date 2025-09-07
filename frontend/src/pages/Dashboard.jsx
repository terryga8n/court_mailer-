import React from 'react';
import { Outlet, Link, Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import { useAuth } from '../context/AuthContext';

// Pages
import CaseOverview from '../pages/CaseOverview';
import CaseSearch from '../pages/CaseSearch';
import NotificationSettings from '../pages/NotificationSettings';
import MyCases from '../pages/MyCases';
import AdminUserManagement from '../pages/AdminUserManagement';
import CalendarPage from '../pages/CalendarPage'; // Optional Welcome Page with Calendar

const Dashboard = () => {
  const { user, setUser } = useAuth();

  const handleLogout = () => {
    setUser(null);
  };

  if (!user) return <Navigate to="/" />;

  return (
    <div className="flex">
      <Sidebar />
      <main className="flex-grow-1 p-4" style={{ background: '#f7f7f7' }}>
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl">Welcome, {user.email}</h1>
          <button onClick={handleLogout}>Logout</button>
        </div>

        <div className="dashboard-content bg-white rounded shadow-sm p-4">
          <Routes>
            <Route path="/" element={<CalendarPage />} />
            {user.role === 'clerk' && <Route path="case-overview" element={<CaseOverview />} />}
            <Route path="case-search" element={<CaseSearch />} />
            <Route path="my-cases" element={<MyCases />} />
            {user.role === 'clerk' && <Route path="notification-settings" element={<NotificationSettings />} />}
            {user.role === 'admin' && <Route path="manage-users" element={<AdminUserManagement />} />}
            <Route path="*" element={<h2>Page not found</h2>} />
          </Routes>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
