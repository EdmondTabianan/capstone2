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

The product module supports:

- Product codes and names.
- Categories and category types.
- Original stock and remaining stock.
- Sold quantities.
- Product prices.
- In-stock and out-of-stock status.
- Product search and filtering.
- Add, view, edit, and delete actions.

### Bale Management

Bales represent bulk shipments or supplies received by the boutique. Authorized admin users can:

- Add and edit bale records.
- Link bales to suppliers.
- Record bale cost and initial quantity.
- Monitor available and remaining stock.
- Search by Bale ID or supplier.
- Record partial or complete receipt.
- Track available, nearly sold, and sold-out bale status.
- Generate barcode or QR labels for supported items.

When a bale is received, the received quantity is updated in the record and the product catalog can be refreshed.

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
```

### Settings

The settings module allows users to manage interface preferences:

- Time zone.
- Date format.
- Language.
- Profile preferences.
- Save and reset actions.

## Scope and System Limitations

The documented system is designed for one boutique branch at a time and does not link branch records. It operates on a local network or localhost environment and is not intended for public internet access.

The system does not include:

- Customer-facing online shopping or a mobile storefront.
- Automatic BIR tax computation or tax filing.
- Real-time synchronization across two or more branches.
- Public cloud hosting as a required deployment mode.

Recommended future improvements include offline transaction recording with later synchronization, stronger security updates, regular staff training, and a feedback channel for reporting software issues.

## Development Methodology

The project follows an Agile Software Development Life Cycle with repeating phases:

1. **Planning** - Identify manual-process problems and gather requirements.
2. **Design** - Create interface layouts, database models, and system workflows.
3. **Development** - Implement modules and integrate client feedback.
4. **Testing** - Find and correct functional and technical errors.
5. **Deployment** - Configure XAMPP, MySQL, and the application in the boutique.
6. **Review** - Verify that the implementation meets the original goals.

Data gathering included client interviews, questionnaires, observations, brainstorming, adviser guidance, and document analysis. For implementation, the recommended approach is a pilot test followed by parallel operation while staff switch from logbooks to the digital system.

## Frontend Architecture

The implementation repository uses a React single-page application with responsive desktop and mobile layouts.

It is designed to integrate with a separate PHP/MySQL backend in `C:\xampp\htdocs\Capstone_Backend`. The backend repository should be reached through XAMPP and phpMyAdmin for local deployment.

### Technology Stack

- React 18
- React DOM
- React Router DOM
- Bootstrap 5
- Lucide React icons
- JsBarcode
- QRCode
- html5-qrcode
- Express 5 for the optional JSON fixture server
- CORS

### Main Frontend Routes

| Route | Module |
| --- | --- |
| `/` | Shows login when signed out; redirects to `/dashboard` after sign-in |
| `/login` | Login |
| `/home` | Redirects to `/dashboard` |
| `/dashboard` | Dashboard |
| `/product` | Product management |
| `/Bales` | Bale management |
| `/supplier` | Supplier management |
| `/income-report` | Income and profit report |
| `/settings` | System settings |
| `/:slug` | Best-effort route resolution |

The sidebar is fixed on desktop and becomes a slide-out navigation drawer on screens below 981 pixels. The 560-pixel breakpoint adjusts summaries and page spacing for small screens.

Authenticated pages include a branded footer with quick links to the main inventory screens. Its three-column desktop layout adapts to two columns on tablets and a stacked layout on narrow mobile screens; the copyright year updates automatically.

The login form posts credentials to `API/login.php`; the backend creates an
HttpOnly session cookie. Existing pages redirect to `/login` until the login
request succeeds. The frontend's user profile is kept in memory and resets on
page reload, so users must sign in again. The dashboard greeting and avatar
initials use the name and role returned for the signed-in user. The UI route
guard does not replace server-side authorization. Logout is available from the
Settings page and destroys the backend session.

## Project Structure

```text
.
|-- public/
|   `-- index.html
|-- server/
|   |-- server.js
|   |-- bales.json
|   |-- products.json
|   `-- suppliers.json
|-- src/
|   |-- App.js
|   |-- index.js
|   |-- assets/css/
|   |-- components/
|   |   |-- SlugResolver.js
|   |   |-- layout/
|   |   |   |-- Footer.js
|   |   |   |-- Footer.css
|   |   |   `-- Sidebar.js
|   |   `-- pages/
|   |       |-- Dashboard.js
|   |       |-- Products.js
|   |       |-- Bales.js
|   |       |-- Supplier.js
|   |       |-- IncomeReport.js
|   |       `-- Settings.js
|   |-- data/
|   |   |-- account.json
|   |   |-- data.json
|   |   |-- pages.json
|   |   `-- product.json
|   `-- services.js/
|       |-- Api.js
|       |-- baleService.js
|       |-- productService.js
|       `-- supplierService.js
|-- package.json
`-- README.md
```

## Prerequisites

- Windows 10 or later.
- Node.js and npm.
- XAMPP with Apache and MySQL.
- Visual Studio Code.
- Google Chrome or another modern browser.
- A compatible backend API.

Recommended development or deployment hardware:

- Intel Celeron N5100/N5105/N4120 or better, or a lower-end compatible processor.
- At least 128 GB SSD.
- At least 8 GB RAM.
- 1366 x 768 display or higher.
- Keyboard, mouse, UPS, and Wi-Fi or Ethernet connectivity.

## Installation

Install the frontend dependencies:

```powershell
npm install
```

Create a `.env` file in the project root:

```env
REACT_APP_API_URL=http://localhost/crms-api
```

Do not include a trailing slash. The request helper adds `.php` to endpoint names. For example:

- `.../crms-api/products.php`
- `.../crms-api/categories.php`
- `.../crms-api/bales.php`
- `.../crms-api/suppliers.php`

## Running the Frontend

Start the React development server:

```powershell
npm start
```

The frontend normally opens at:

```text
http://localhost:3000
```

Restart the React server after changing `.env`.

## Optional Express Fixture Server

Start the included JSON server:

```powershell
npm run server
```

It listens on `http://localhost:5001` and exposes:

- `/api/products`
- `/api/bales`
- `/api/suppliers`

The fixture server uses:

- `server/products.json`
- `server/bales.json`
- `server/suppliers.json`

The React API helper currently expects PHP-style endpoints with a `.php` suffix, while the Express server uses `/api/...` routes. Configure or adapt one of these conventions before using both servers together.

## API Integration

API calls are centralized in `src/services.js/Api.js`. The helper sends JSON bodies and `Accept: application/json`, includes credentials for the backend PHP session, validates JSON and array responses, and returns API-provided error messages.

Service wrappers are organized in:

- `src/services.js/productService.js`
- `src/services.js/baleService.js`
- `src/services.js/supplierService.js`

Product and category lists load from the MySQL-backed PHP endpoints. Product writes and category creation are not implemented in the PHP backend yet. Bale and supplier pages use their existing API services.
The Settings account table loads users from `API/users.php`; the backend requires an active Admin session. Admins can add accounts with a name, username, email, password, and role; the backend validates uniqueness and hashes the password before saving.

## Backup and Data Recovery

The documented backup procedure is:

- Save database and system copies every two weeks on Saturday after the boutique closes.
- Retain monthly backup records.
- Send backup files to the developer through email or Google Drive.
- Store the original copy on a flash drive or external disk in a safe location.
- Restore data with the IT staff or developers if records are lost or deleted.
- Verify that the hardware, software, and latest system version are ready before migration or recovery.

The backup schedule should include inventory, sales, income, user accounts, settings, and supplier records.

## Training and Implementation

The recommended adoption plan uses:

- **Pilot implementation:** A few staff members test the system during normal operations.
- **Parallel implementation:** Staff continue temporary logbook records while comparing them with the digital system.
- **Staff training:** Users learn login, inventory updates, sales recording, stock checks, and report viewing through browser-based demonstrations.
- **Final verification:** Developers test the software and browser twice, then verify device performance before handover.

## Production Build

Create a production build:

```powershell
npm run build
```

The output is written to `build/`.

Preview the generated build:

```powershell
npm run preview
```

The preview script serves the build on port 3000.

## Current Implementation Notes

- Settings account data is loaded from the backend API for active Admin users; `src/data/account.json` is a legacy fixture.
- Static route metadata is loaded from `src/data/pages.json`.
- Legacy JSON fixtures remain for reference and do not replace API-backed screens.
- Many save actions persist complete in-memory arrays rather than individual REST resources.
- Settings controls and account actions may be demonstrations rather than shared database operations.
- The optional Express server and the frontend API helper use different endpoint conventions.
- The repository does not currently provide an automated test script.
