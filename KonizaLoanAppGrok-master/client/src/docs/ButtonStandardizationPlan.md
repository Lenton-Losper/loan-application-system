# Button Standardization Implementation Plan

## Overview

This document outlines the plan to standardize button styling across the Koniza Loan Application to match the client dashboard style.

## Changes Made So Far

1. Updated the Button component in `client/src/components/UI/Button.jsx` to include the `action` variant style
2. Updated action buttons in:
   - `ManageUsers.jsx`
   - `ManageLoans.jsx`
   - `ClientDashboard.jsx`
   - `MyLoans.jsx`

## Remaining Pages to Update

Below are the remaining pages where buttons need to be standardized:

### High Priority Pages

- [ ] `LoanApplication.jsx`
- [ ] `ClientForm.jsx`
- [ ] `Login.jsx`
- [ ] `ChangePassword.jsx`
- [ ] `AdminDashboard.jsx`
- [ ] `StaffDashboard.jsx`

### Modal Components

- [ ] `BankInfoForm.jsx`
- [ ] `LoanDetails.jsx`
- [ ] `LoanEditForm.jsx`
- [ ] All forms in the `components/Forms` directory

### Management Pages

- [ ] `ManageClients.jsx`
- [ ] `ManageInterestRates.jsx`
- [ ] `ManageRoles.jsx`

## Implementation Instructions

1. Import the Button component:
   ```jsx
   import Button from '../components/UI/Button';
   ```

2. Replace standard buttons with the Button component:
   ```jsx
   // Before
   <button
     onClick={handleAction}
     className="inline-flex items-center px-2 py-1 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-500"
   >
     Action Name
   </button>

   // After
   <Button
     onClick={handleAction}
     variant="action"
   >
     Action Name
   </Button>
   ```

3. For dropdown action buttons, use the `action` variant:
   ```jsx
   <Button
     onClick={handleShowDropdown}
     variant="action"
   >
     Actions <span className="ml-1">▼</span>
   </Button>
   ```

4. For primary action buttons, use the `primary` variant:
   ```jsx
   <Button
     onClick={handlePrimaryAction}
     variant="primary"
   >
     Submit
   </Button>
   ```

5. For secondary/cancel buttons, use the `secondary` variant:
   ```jsx
   <Button
     onClick={handleCancel}
     variant="secondary"
   >
     Cancel
   </Button>
   ```

## Button Types

Use the appropriate variant for different actions:

- `primary`: Main actions (Submit, Save, Continue)
- `secondary`: Secondary actions (Cancel, Back)
- `danger`: Destructive actions (Delete, Remove)
- `success`: Positive actions (Approve, Confirm)
- `warning`: Warning actions (Warning, Alert)
- `info`: Informational actions (Help, Info)
- `action`: Action buttons with dropdown menus
- `text`: Text-only buttons for subtle actions

## Styling Notes

- The `action` variant matches the client dashboard style with a white background and gray border
- Hover states are consistent across all button variants
- Focus states include a ring for accessibility
- Buttons are properly sized with appropriate padding based on the `size` prop

## Testing

After updating each page, test the following:

1. Button appearance matches the client dashboard style
2. Hover states work correctly
3. Button actions function properly
4. Mobile responsiveness is maintained

## Timeline

- Week 1: Update high priority pages
- Week 2: Update modal components
- Week 3: Update remaining management pages
- Week 4: Final testing and review
