import React, { useState } from 'react';
import Sidebar from './Sidebar';
import { Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';

const DashboardLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Mobile menu button */}
      <button 
        onClick={() => setSidebarOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-20 p-3 bg-white text-blue-600 rounded-md shadow-md border border-gray-200 hover:bg-blue-50 transition-colors duration-200 min-w-12 min-h-12 flex items-center justify-center"
        aria-label="Open menu"
      >
        <Menu size={24} />
      </button>
      
      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-30 z-30 lg:hidden backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      
      {/* Sidebar - responsive */}
      <div className={`fixed lg:sticky top-0 h-screen inset-y-0 left-0 transform ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 transition-transform duration-300 ease-in-out z-40 bg-white border-r border-gray-100`}>
        <Sidebar onCloseMobile={() => setSidebarOpen(false)} />
      </div>
      
      {/* Main content */}
      <div className="flex-1 overflow-auto">
        <div className="pt-20 lg:pt-4 px-4 py-4 sm:px-6 md:px-8">
          <Outlet /> {/* Renders the child route component */}
        </div>
      </div>
    </div>
  );
};

export default DashboardLayout;