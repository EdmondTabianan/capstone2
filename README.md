# Web-Based Stock and Profit Monitoring System with Barcode Scanning and Reports for Lesly's RTW and Ukay Boutique

## Project Overview

Lesly's RTW & Ukay Boutique is a retail boutique that sells ready-to-wear clothing and affordable ukay-ukay finds. The proposed system replaces manual logbooks and handwritten profit calculations with a web-based inventory and reporting platform.

The system is intended to help the owner and staff:

- Record stock received and stock sold.
- Monitor remaining inventory in real time.
- Manage product categories and category types.
- Track suppliers and bale purchases.
- Identify fast-selling and low-stock products.
- Calculate sales, expenses, and net profit.
- Generate inventory and financial reports.
- Protect records through account roles and backup procedures.

The project was developed using a local web architecture. XAMPP provides the local server environment, MySQL/phpMyAdmin stores the application data, Visual Studio Code is used for development, and Google Chrome or another browser provides access.

## Project Goals

- Replace manual inventory and income logbooks with digital records.
- Automatically update stock levels after purchases and sales.
- Reduce errors in customer billing and profit calculations.
- Maintain a digital history of items coming in and going out.
- Keep inventory and private business information accessible only to authorized users.
- Help management make decisions through financial summaries and graphs.
- Provide a fast, organized, and reliable way to monitor boutique operations.

## System Users

### Owner / Admin

The owner or administrator has full access to management functions, including:

- User and role management.
- Inventory and category management.
- Bale and supplier management.
- Stock and price updates.
- Product and sales history.
- Income, expense, revenue, and profit reports.
- Dashboard graphs and account settings.
- Backup and recovery procedures.

### Staff

Staff users have limited operational access:

- Login and password recovery.
- View and update inventory according to assigned permissions.
- Record or review product transactions.
- Check stock availability.
- View permitted inventory and income information.

## Main System Modules

### Authentication

- Username and password login.
- Owner and staff account roles.
- Forgot-password recovery through a One-Time Password (OTP) sent to the connected Gmail account.
- Password confirmation before a new password is saved.

### Dashboard

The admin dashboard presents:

- Total products, categories, and users.
- Today's income and earnings.
- Latest purchased, newly added, and highest-selling products.
- Income, profit, and revenue graphs.
- Daily and monthly performance summaries.
- Optional date-based financial views.

### User Management

The administrator can:

- Add, view, edit, activate, deactivate, or delete users.
- Assign Admin or Staff roles.
- Maintain employee names, usernames, email addresses, and account status.

### Categories and Category Types

The inventory is organized through a two-level structure:

- Main categories, such as Tops, Bottoms, and Accessories.
- Category types, such as Hoodies, Jeans, or Watches.

Authorized users can add categories and types, search the inventory, filter products, and view stock counts under each category.

### Product Management

Products are displayed as individual inventory-batch cards, not grouped or
combined product rows. Each bale/product entry is a separate batch, so matching
product names from different Bale IDs or suppliers retain independent stock,
sold quantity, remaining quantity, and acquisition cost. Cards show the product
name and code, category and category type, Bale ID, supplier, available stock,
and selling price. Acquisition cost is returned only for Admin sessions and is
shown only to Admin users. Legacy stock without a bale link is shown separately
as unassigned stock and cannot have its batch sold quantity edited.

Users can search by product name or product code, and filter by main category,
category type, Bale ID, supplier, and stock status. Editing sold quantity
updates only the selected bale batch; bale and supplier links are maintained
through Bale Management and cannot be changed on a product card.

The database keeps product identity in `products` and uses each
`bale_items` row (product + bale) as its inventory batch. Supplier identity is
derived from the related bale. Batch receipts and sales/returns are recorded in
`stock_movements` with that bale ID, allowing the system to track received,
sold, and remaining stock independently without duplicating general product
records.

### Bale Management

Bales represent bulk shipments or supplies received by the boutique. Authorized admin users can:

- Add and edit bale records.
- Link bales to suppliers.
- Record bale cost and initial quantity.
- Monitor available and remaining stock.
- Search by Bale ID or supplier.
- Record partial or complete receipt.
- Track pending, available, nearly sold, and sold-out bale status.
- Generate barcode or QR labels for supported items.

Ordering a bale sends it to the PHP backend and waits for the save response
before the row and its barcode/QR label are shown as successful. The pending
order is stored in MySQL with its supplier and product lines, so it remains
available after refreshing. Receiving a saved order updates the received
quantity and product stock through the backend.

### Supplier Management

The supplier module provides a private directory for supplier information:

- Supplier name.
- Contact number or email.
- Business address.
- Additional notes.
- Active or inactive status.
- Add, view, edit, and delete actions.
- Search and filter controls.

### Income and Profit Reports

The reporting module provides:

- Daily, weekly, monthly, and date-specific income views.
- Category income summaries.
- Expense summaries.
- Total expense calculations.
- Net profit calculations.
- Income, expense, cost-of-sales, rent, and revenue charts.
- Profit margin and financial totals.
- Browser printing and CSV export.

The current frontend's income report uses the following calculations:

```text
Total income = bale cost + bale profit
Total expenses = total bale acquisition cost
Net profit = bale profit
Profit margin = net profit / total income