import React from 'react';
import PropTypes from 'prop-types';

/**
 * Table - A reusable minimalist table component
 * 
 * @param {Object} props
 * @param {Array} props.columns - Array of column definitions
 * @param {Array} props.data - Array of data objects
 * @param {boolean} props.isLoading - Whether the table is loading
 * @param {string} props.emptyMessage - Message to display when there's no data
 * @param {boolean} props.compact - Whether to use compact styling
 * @param {boolean} props.hoverable - Whether rows should change on hover
 * @param {string} props.className - Additional classes to apply
 * @param {Function} props.onRowClick - Optional callback when a row is clicked
 */
const Table = ({
  columns = [],
  data = [],
  isLoading = false,
  emptyMessage = "No data available",
  compact = false,
  hoverable = true,
  className = '',
  onRowClick,
}) => {
  const cellPadding = compact ? 'px-2 py-1.5' : 'px-3 py-2';
  
  return (
    <div className={`w-full overflow-x-auto rounded-lg border border-gray-100 shadow-sm ${className}`}>
      <table className="min-w-full divide-y divide-gray-100">
        <thead>
          <tr className="bg-gray-50">
            {columns.map((column, index) => (
              <th
                key={index}
                className={`${cellPadding} text-left text-xs font-medium text-gray-500 uppercase tracking-wider`}
                style={{ width: column.width }}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-100">
          {isLoading ? (
            <tr>
              <td colSpan={columns.length} className="text-center py-4">
                <div className="flex items-center justify-center">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500"></div>
                  <span className="ml-2 text-sm text-gray-500">Loading...</span>
                </div>
              </td>
            </tr>
          ) : data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="text-center py-4 text-sm text-gray-500">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, rowIndex) => (
              <tr 
                key={rowIndex} 
                className={`${rowIndex % 2 === 0 ? 'bg-white' : 'bg-gray-50'} ${hoverable ? 'hover:bg-blue-50' : ''} ${onRowClick ? 'cursor-pointer' : ''} transition-colors`}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((column, colIndex) => (
                  <td key={colIndex} className={`${cellPadding} text-sm text-gray-700`}>
                    {column.cell ? column.cell(row) : row[column.accessor]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};

/**
 * ResponsiveTable - Table component that becomes cards on mobile
 * 
 * @param {Object} props
 * @param {Array} props.columns - Array of column definitions
 * @param {Array} props.data - Array of data objects
 * @param {boolean} props.isLoading - Whether the table is loading
 * @param {string} props.emptyMessage - Message to display when there's no data
 * @param {string} props.className - Additional classes to apply
 * @param {string} props.labelWidth - Width of labels in mobile view
 * @param {Function} props.onRowClick - Optional callback when a row is clicked
 */
export const ResponsiveTable = ({
  columns = [],
  data = [],
  isLoading = false,
  emptyMessage = "No data available",
  className = '',
  labelWidth = '35%',
  onRowClick,
  rowClassName,
  headerClassName = '',
}) => {
  return (
    <div className={className}>
      {/* Regular table (hidden on small screens) */}
      <div className="hidden md:block">
        <Table
          columns={columns}
          data={data}
          isLoading={isLoading}
          emptyMessage={emptyMessage}
          onRowClick={onRowClick}
          className={headerClassName}
        />
      </div>
      
      {/* Card view for mobile */}
      <div className="md:hidden space-y-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-gray-400"></div>
            <span className="ml-2 text-sm text-gray-500">Loading...</span>
          </div>
        ) : data.length === 0 ? (
          <div className="text-center py-8 text-sm text-gray-500">
            {emptyMessage}
          </div>
        ) : (
          data.map((row, rowIndex) => (
            <div 
              key={rowIndex} 
              className={`${rowIndex % 2 === 0 ? 'bg-white' : 'bg-gray-50'} rounded-lg shadow-sm border border-gray-100 overflow-hidden ${onRowClick ? 'cursor-pointer' : ''} hover:bg-blue-50 transition-colors`}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              <dl>
                {columns.map((column, colIndex) => (
                  <div key={colIndex} className="px-3 py-2 flex border-b last:border-b-0">
                    <dt className="text-xs font-medium text-gray-500" style={{ width: labelWidth }}>
                      {column.header}
                    </dt>
                    <dd className="text-sm text-gray-700 ml-3">
                      {column.cell ? column.cell(row) : (row[column.accessor] || '-')}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

Table.propTypes = {
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      accessor: PropTypes.string.isRequired,
      header: PropTypes.string.isRequired,
      cell: PropTypes.func,
      width: PropTypes.string,
    })
  ).isRequired,
  data: PropTypes.array.isRequired,
  isLoading: PropTypes.bool,
  emptyMessage: PropTypes.string,
  compact: PropTypes.bool,
  hoverable: PropTypes.bool,
  className: PropTypes.string,
  onRowClick: PropTypes.func
};

ResponsiveTable.propTypes = {
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      accessor: PropTypes.string.isRequired,
      header: PropTypes.string.isRequired,
      cell: PropTypes.func,
      width: PropTypes.string
    })
  ).isRequired,
  data: PropTypes.array.isRequired,
  isLoading: PropTypes.bool,
  emptyMessage: PropTypes.string,
  className: PropTypes.string,
  labelWidth: PropTypes.string,
  onRowClick: PropTypes.func,
  rowClassName: PropTypes.oneOfType([PropTypes.string, PropTypes.func]),
  headerClassName: PropTypes.string
};

export default Table;
