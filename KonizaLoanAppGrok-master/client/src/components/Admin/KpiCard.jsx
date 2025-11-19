import React from 'react';

const KpiCard = ({ label, value, color = 'blue', right = null }) => {
  const colorClasses = {
    blue: 'text-blue-700',
    green: 'text-green-700',
    red: 'text-red-700',
    amber: 'text-amber-700',
    gray: 'text-gray-700',
  };
  const cls = colorClasses[color] || colorClasses.blue;
  return (
    <div className="bg-white rounded-lg shadow p-4 border border-gray-100 flex items-start justify-between">
      <div>
        <div className="text-xs text-gray-500">{label}</div>
        <div className={`text-2xl font-bold mt-1 ${cls}`}>{value}</div>
      </div>
      {right}
    </div>
  );
};

export default KpiCard;
