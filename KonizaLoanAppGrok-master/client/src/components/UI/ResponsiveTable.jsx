import React from 'react';
import './ResponsiveTable.css';

/**
 * A responsive table component that displays as cards on mobile and a traditional table on desktop
 * 
 * @param {Object} props
 * @param {Array} props.columns - Array of column objects with { id, label, format, className }
 * @param {Array} props.data - Array of data objects to display
 * @param {Function} props.onRowClick - Optional function to call when a row is clicked
 * @param {String} props.emptyMessage - Message to show when there's no data
 * @param {Function} props.renderMobileCard - Optional function to customize mobile card rendering
 * @param {Function} props.renderActions - Optional function to render action buttons
 */
const ResponsiveTable = ({
  columns,
  data = [],
  onRowClick,
  emptyMessage = 'No data found',
  renderMobileCard,
  renderActions,
  className = ''
}) => {
  // Helper to render cell value with optional formatter
  const renderCellValue = (row, column) => {
    const value = row[column.id];
    if (column.format) {
      return column.format(value, row);
    }
    return value;
  };

  // Default mobile card renderer
  const defaultMobileCard = (row, index) => (
    <div 
      key={index} 
      className={`responsive-table-card ${onRowClick ? 'cursor-pointer' : ''}`}
      onClick={() => onRowClick && onRowClick(row)}
    >
      {columns.map(column => (
        <div key={column.id} className="responsive-table-card-item">
          <div className="responsive-table-card-label">{column.label}</div>
          <div className="responsive-table-card-value">
            {renderCellValue(row, column)}
          </div>
        </div>
      ))}
      {renderActions && (
        <div className="responsive-table-card-actions">
          {renderActions(row)}
        </div>
      )}
    </div>
  );

  return (
    <div className={`responsive-table-container ${className}`}>
      {/* Desktop View - Table */}
      <div className="responsive-table-desktop">
        <table className="responsive-table">
          <thead>
            <tr>
              {columns.map(column => (
                <th 
                  key={column.id} 
                  className={column.className || ''}
                >
                  {column.label}
                </th>
              ))}
              {renderActions && <th className="responsive-table-actions-header">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (renderActions ? 1 : 0)} className="responsive-table-empty">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row, index) => (
                <tr 
                  key={index} 
                  className={onRowClick ? 'cursor-pointer' : ''}
                  onClick={() => onRowClick && onRowClick(row)}
                >
                  {columns.map(column => (
                    <td 
                      key={column.id} 
                      className={column.className || ''}
                    >
                      {renderCellValue(row, column)}
                    </td>
                  ))}
                  {renderActions && (
                    <td className="responsive-table-actions">
                      {renderActions(row)}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile View - Cards */}
      <div className="responsive-table-mobile">
        {data.length === 0 ? (
          <div className="responsive-table-empty-card">
            {emptyMessage}
          </div>
        ) : (
          data.map((row, index) => (
            renderMobileCard ? renderMobileCard(row, index) : defaultMobileCard(row, index)
          ))
        )}
      </div>
    </div>
  );
};

export default ResponsiveTable;
