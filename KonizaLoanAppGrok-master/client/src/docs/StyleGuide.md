# Koniza Loan Application Style Guide

## Button Component

Use the `Button` component for consistent styling across the application. The component supports multiple variants, sizes, and states.

### Import
```jsx
import Button from '../components/UI/Button';
```

### Basic Usage
```jsx
<Button variant="primary" onClick={handleClick}>
  Click Me
</Button>
```

### Button Variants
- `primary` (default): Blue background - use for main actions
- `secondary`: Gray background - use for secondary actions
- `danger`: Red background - use for destructive actions
- `success`: Green background - use for confirmation actions
- `warning`: Yellow background - use for warning actions
- `info`: Indigo background - use for informational actions
- `text`: Transparent background - use for subtle actions
- `action`: White background with gray border - use for action buttons with dropdown

### Button Sizes
- `sm`: Small - use for compact areas or in tables
- `md` (default): Medium - use for most scenarios
- `lg`: Large - use for prominent actions

### Button Props
- `variant`: The button style variant
- `size`: The button size
- `fullWidth`: Whether the button should take up full width
- `disabled`: Whether the button is disabled
- `outlined`: Whether to show an outlined version (border with transparent background)
- `children`: The button content
- `onClick`: The click handler function
- `type`: The button type (button, submit, reset)
- `className`: Additional CSS classes
- `icon`: Optional icon to show before text

### Examples

Primary button (default):
```jsx
<Button onClick={handleClick}>
  Submit
</Button>
```

Secondary button:
```jsx
<Button variant="secondary" onClick={handleCancel}>
  Cancel
</Button>
```

Danger button:
```jsx
<Button variant="danger" onClick={handleDelete}>
  Delete
</Button>
```

Small outlined button:
```jsx
<Button variant="primary" size="sm" outlined>
  Details
</Button>
```

Disabled button:
```jsx
<Button disabled>
  Cannot Submit
</Button>
```

## Table Styling

The application uses consistent alternating row colors for tables using the `ResponsiveTable` component.

### Import
```jsx
import ResponsiveTable from '../components/ResponsiveTable';
```

### Basic Usage
```jsx
<ResponsiveTable
  data={users}
  columns={[
    {
      field: 'email',
      header: 'Email',
      formatter: (value) => <span className="font-medium">{value}</span>
    },
    {
      field: 'role_name',
      header: 'Role'
    }
  ]}
  keyField="id"
  isLoading={isLoading}
  emptyMessage="No users found."
  headerClassName="bg-gray-50"
  rowClassName={(row, index) => index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
/>
```

### ResponsiveTable Props
- `data`: Array of objects representing the table data
- `columns`: Array of column configuration objects
- `keyField`: The field in data objects to use as unique key
- `onRowClick`: Optional callback when a row is clicked
- `emptyMessage`: Message to display when data array is empty
- `isLoading`: Whether the data is currently loading
- `actions`: Array of action button configurations
- `className`: Additional CSS class for the table container
- `headerClassName`: Additional CSS class for the table header
- `rowClassName`: Function or string determining row styling - default alternates between white and light gray

### Implementing Alternating Row Colors
Always use the following pattern for consistent alternating row colors:
```jsx
rowClassName={(row, index) => index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
```

## Color Palette

The application uses a consistent color palette based on Tailwind CSS colors:

- **Primary Blue**: 
  - Background: `bg-blue-50` (light blue background)
  - Text: `text-blue-700` (dark blue text)
  - Hover: `hover:bg-blue-100` (slightly darker blue on hover)
  
- **Secondary Gray**:
  - Background: `bg-gray-50` (light gray background)
  - Text: `text-gray-700` (dark gray text)
  - Hover: `hover:bg-gray-100` (slightly darker gray on hover)
  
- **Success Green**:
  - Background: `bg-green-50` (light green background)
  - Text: `text-green-700` (dark green text)
  - Hover: `hover:bg-green-100` (slightly darker green on hover)
  
- **Danger Red**:
  - Background: `bg-red-50` (light red background)
  - Text: `text-red-700` (dark red text)
  - Hover: `hover:bg-red-100` (slightly darker red on hover)
  
- **Warning Yellow**:
  - Background: `bg-yellow-50` (light yellow background)
  - Text: `text-yellow-700` (dark yellow text)
  - Hover: `hover:bg-yellow-100` (slightly darker yellow on hover)

## Form Elements

Form inputs should use consistent styling:

```jsx
<input
  type="text"
  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
  placeholder="Enter text..."
/>
```

## Common UI Patterns

### Status Badges

```jsx
<span className={`px-2 py-1 rounded-full text-xs font-semibold ${
  status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
}`}>
  {status}
</span>
```

### Card Headers

```jsx
<div className="flex items-center mb-4 pb-2 border-b border-blue-100">
  <h3 className="text-base font-medium text-blue-800">Card Title</h3>
</div>
```

### Section Headers

```jsx
<h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
  Page Title
</h1>
```
