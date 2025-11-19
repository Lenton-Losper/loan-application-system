import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { ResponsiveTable as MinimalistResponsiveTable } from './UI/Table';

/**
 * ResponsiveTable - A responsive table component with minimalist styling
 * 
 * @param {Object} props
 * @param {Array} props.data - Array of objects representing the table data
 * @param {Array} props.columns - Array of column configuration objects
 * @param {string} props.keyField - The field in data objects to use as unique key
 * @param {Function} props.onRowClick - Optional callback when a row is clicked
 * @param {string} props.emptyMessage - Message to display when data array is empty
 * @param {boolean} props.isLoading - Whether the data is currently loading
 * @param {Array} props.actions - Array of action button configurations
 * @param {string} props.className - Additional CSS class for the table container
 */
const ResponsiveTable = ({
  data = [],
  columns = [],
  keyField = 'id',
  onRowClick,
  emptyMessage = 'No data available',
  isLoading = false,
  actions = [],
  className = '',
  headerClassName = '',
  rowClassName = (row, index) => index % 2 === 0 ? 'bg-white' : 'bg-gray-50'
}) => {
  const [activeRow, setActiveRow] = useState(null);

  // Convert existing columns to minimalist table format
  const minimalistColumns = columns.map(col => ({
    header: col.header,
    accessor: col.field,
    cell: col.formatter ? row => col.formatter(row[col.field], row) : undefined,
    width: col.width
  }));

  // Add actions column if needed
  if (actions && actions.length > 0) {
    minimalistColumns.push({
      header: 'Actions',
      accessor: '_actions',
      cell: row => (
        <div className="flex items-center space-x-2">
          {actions
            .filter(action => !action.condition || action.condition(row))
            .map((action, idx) => (
              <button
                key={idx}
                onClick={e => {
                  e.stopPropagation();
                  action.onClick(row);
                }}
                className={`inline-flex items-center px-2 py-1 text-xs font-medium rounded-md ${
                  action.className || 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                }`}
                disabled={action.disabled ? action.disabled(row) : false}
                title={action.tooltip || action.label}
              >
                {action.icon && <span className="mr-1">{action.icon}</span>}
                {action.label}
              </button>
            ))}
        </div>
      )
    });
  }

  // Handle row click events
  const handleRowClick = row => {
    if (onRowClick) {
      onRowClick(row);
    }
  };

  return (
    <div className="min-w-full">
      <MinimalistResponsiveTable
        columns={minimalistColumns}
        data={data}
        isLoading={isLoading}
        emptyMessage={emptyMessage}
        className={className}
        onRowClick={handleRowClick ? row => handleRowClick(row) : undefined}
        labelWidth="40%"
      />
    </div>
  );
};

ResponsiveTable.propTypes = {
  data: PropTypes.array.isRequired,
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      field: PropTypes.string.isRequired,
      header: PropTypes.string.isRequired,
      formatter: PropTypes.func,
      headerRenderer: PropTypes.func,
      className: PropTypes.string,
      headerClassName: PropTypes.string,
      showInMobile: PropTypes.bool,
      width: PropTypes.string
    })
  ).isRequired,
  keyField: PropTypes.string,
  onRowClick: PropTypes.func,
  emptyMessage: PropTypes.string,
  isLoading: PropTypes.bool,
  actions: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      onClick: PropTypes.func.isRequired,
      condition: PropTypes.func,
      disabled: PropTypes.func,
      className: PropTypes.string,
      icon: PropTypes.node,
      tooltip: PropTypes.string
    })
  ),
  className: PropTypes.string,
  headerClassName: PropTypes.string,
  rowClassName: PropTypes.oneOfType([PropTypes.string, PropTypes.func])
};

export default ResponsiveTable;
