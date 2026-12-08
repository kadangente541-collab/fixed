**MASTER BLUEPRINT, PRD & MASTER CODING PROMPT**  
**ENTERPRISE FIXED ASSET & LEASE ACCOUNTING MANAGEMENT SYSTEM**  
**Product Category:** Enterprise Financial Management Software **Product Type:** Full-Stack Web Application **Architecture:** Enterprise Modular Architecture **Organization Scope:** Multi-Company / Holding **Accounting Standards:** PSAK + IFRS (Dual Accounting Book) **Asset Management:** Full Asset Lifecycle Management **Lease Accounting:** Full Lease & Contract Intelligence **Depreciation:** Multiple Methods + Component Accounting **AI Integration:** AI Analyst + Predictive Analytics **Backend:** Supabase / PostgreSQL **Frontend Deployment:** Vercel **Database Architecture:** Centralized Relational Database **Interface:** Responsive Enterprise Web Application **Development Approach:** Repository-First, Phased Development, Test-Driven Validation  
  
**PART 1 — PROJECT DEFINITION**  
**1.1 Product Vision**  
Bangun sebuah Enterprise Fixed Asset & Lease Accounting Management System yang komprehensif, terintegrasi, akurat secara akuntansi, dan mampu mengelola seluruh siklus hidup aset tetap serta kontrak sewa perusahaan.  
Sistem dirancang untuk perusahaan tunggal, perusahaan grup, holding, dan organisasi dengan banyak entitas hukum.  
Platform harus mampu mengelola aset mulai dari perencanaan investasi, pengadaan, perolehan, kapitalisasi, penggunaan, penyusutan, pemeliharaan, transfer, impairment, revaluation, hingga disposal.  
Selain itu, sistem harus memiliki kemampuan mengelola seluruh aspek lease accounting, termasuk identifikasi kontrak sewa, pengukuran awal, Right-of-Use Asset (ROU), Lease Liability, pembayaran, bunga, depresiasi, modifikasi kontrak, remeasurement, dan pengungkapan laporan keuangan.  
Sistem menggunakan dual accounting book untuk mengelola perbedaan perlakuan akuntansi antara PSAK dan IFRS, serta fiscal book untuk kebutuhan rekonsiliasi perpajakan.  
Platform harus mempunyai centralized accounting engine, workflow approval, financial integration, enterprise dashboard, reporting engine, dan AI-powered financial intelligence.  
**1.2 Product Objectives**  
Tujuan utama:  
1. Mengotomatisasi administrasi aset tetap.  
2. Meningkatkan akurasi perhitungan penyusutan.  
3. Mengelola komponen aset dengan masa manfaat berbeda.  
4. Mengelola aset dalam pembangunan (CIP).  
5. Mengontrol seluruh pergerakan aset.  
6. Mengelola kontrak sewa secara terpusat.  
7. Mengotomatisasi penghitungan ROU dan Lease Liability.  
8. Memisahkan pencatatan PSAK, IFRS, dan fiskal.  
9. Mengotomatisasi jurnal akuntansi.  
10. Meningkatkan pengendalian CAPEX.  
11. Mengintegrasikan proses procurement, AP, GL, cost accounting, budget, tax, dan financial reporting.  
12. Meningkatkan transparansi nilai dan kondisi aset.  
13. Mengidentifikasi anomali biaya dan risiko aset.  
14. Menyediakan predictive maintenance.  
15. Menyediakan AI-assisted financial analysis.  
16. Menghasilkan laporan manajemen dan laporan keuangan yang dapat ditelusuri.  
**1.3 Product Scope**  
Sistem wajib mencakup:  

| Domain         | Scope                               |
| -------------- | ----------------------------------- |
| Organization   | Multi-company and holding           |
| Asset Master   | Complete asset register             |
| Acquisition    | Asset acquisition                   |
| Capitalization | Asset recognition                   |
| CIP            | Construction in Progress            |
| Component      | Component accounting                |
| Depreciation   | Multiple depreciation methods       |
| Accounting     | PSAK, IFRS, Fiscal                  |
| Maintenance    | Preventive, corrective, predictive  |
| Verification   | Physical asset verification         |
| Transfer       | Asset movement                      |
| Impairment     | Asset impairment                    |
| Revaluation    | Asset revaluation                   |
| Disposal       | Asset derecognition                 |
| Lease          | Full lease management               |
| ROU            | Right-of-Use Asset                  |
| Liability      | Lease Liability                     |
| CAPEX          | Investment management               |
| Integration    | Financial system integration        |
| Analytics      | Asset and lease analytics           |
| AI             | AI analyst and predictive analytics |
| Reporting      | Financial and operational reports   |
| Security       | RBAC, RLS, audit trail              |
  
**1.4 Out of Scope**  
Hal-hal berikut bukan fungsi utama sistem, kecuali diperlukan sebagai integrasi:  
* Full payroll processing.  
* Full inventory warehouse management.  
* Full procurement marketplace.  
* Full accounts receivable.  
* Full banking system.  
* General-purpose CRM.  
* Full project management platform.  
Sistem boleh menyediakan adapter dan interface integrasi untuk kebutuhan tersebut.  
  
**PART 2 — PRODUCT REQUIREMENTS DOCUMENT (PRD)**  
**2.1 Target Users**  
**A. Executive Management**  
Pengguna:  
* CEO.  
* CFO.  
* Finance Director.  
* COO.  
* Holding Management.  
Kebutuhan:  
* Melihat total aset perusahaan.  
* Melihat nilai buku aset.  
* Melihat total liabilitas sewa.  
* Menganalisis CAPEX.  
* Melihat tren depresiasi.  
* Mengetahui efisiensi penggunaan aset.  
* Mengidentifikasi risiko aset.  
* Mendapatkan rekomendasi strategis.  
**B. Finance Department**  
Pengguna:  
* Finance Manager.  
* Financial Controller.  
* Asset Accountant.  
* Lease Accountant.  
* General Ledger Accountant.  
* Tax Accountant.  
Kebutuhan:  
* Mengelola register aset.  
* Memproses kapitalisasi.  
* Menghitung penyusutan.  
* Mengelola dual accounting book.  
* Mengelola jurnal.  
* Mengelola rekonsiliasi.  
* Mengelola lease accounting.  
* Menyusun laporan keuangan.  
**C. Operational Department**  
Pengguna:  
* Asset Manager.  
* Maintenance Manager.  
* Facility Manager.  
* Department Head.  
* Asset Custodian.  
Kebutuhan:  
* Melihat aset yang menjadi tanggung jawab.  
* Mengajukan pemeliharaan.  
* Melakukan verifikasi fisik.  
* Mengajukan transfer aset.  
* Memperbarui kondisi aset.  
* Melihat histori perawatan.  
**D. Procurement Department**  
Kebutuhan:  
* Mengajukan perolehan aset.  
* Menghubungkan purchase order.  
* Menghubungkan goods receipt.  
* Memantau realisasi CAPEX.  
* Mengirim data pengadaan untuk kapitalisasi.  
**E. Internal Auditor**  
Kebutuhan:  
* Melihat audit trail.  
* Memeriksa histori transaksi.  
* Memeriksa approval.  
* Memeriksa perubahan data.  
* Memeriksa jurnal.  
* Memeriksa rekonsiliasi.  
  
**PART 3 — ENTERPRISE FUNCTIONAL MODULES**  
**3.1 Organization & Holding Management**  
Fitur:  
* Organization Register.  
* Holding Management.  
* Company Register.  
* Legal Entity Management.  
* Branch Management.  
* Department Management.  
* Cost Center.  
* Profit Center.  
* Project.  
* Business Unit.  
* Location.  
* Company Hierarchy.  
* Consolidated View.  
* Organization Permissions.  
Setiap company memiliki konfigurasi sendiri:  
* Company Code.  
* Company Name.  
* Legal Name.  
* Tax Identification.  
* Functional Currency.  
* Reporting Currency.  
* Accounting Calendar.  
* Fiscal Year.  
* Chart of Accounts Mapping.  
* Accounting Books.  
* Asset Policies.  
* Approval Matrix.  
Acceptance criteria:  
* Dapat membuat lebih dari satu company.  
* Dapat menghubungkan subsidiary dengan holding.  
* Data company terisolasi.  
* Holding dapat melihat data anak perusahaan sesuai kewenangan.  
* Laporan dapat difilter berdasarkan entitas.  
**3.2 Asset Master Management**  
Fitur:  
* Asset Register.  
* Asset Classification.  
* Asset Category.  
* Asset Subcategory.  
* Asset Identification.  
* Asset Numbering.  
* Serial Number.  
* Barcode.  
* QR Code.  
* Asset Image.  
* Asset Documents.  
* Asset Location.  
* Asset Custodian.  
* Asset Condition.  
* Asset Status.  
* Asset History.  
Informasi aset:  
* Asset ID.  
* Asset Code.  
* Asset Name.  
* Description.  
* Company.  
* Branch.  
* Department.  
* Cost Center.  
* Profit Center.  
* Project.  
* Location.  
* Category.  
* Manufacturer.  
* Brand.  
* Model.  
* Serial Number.  
* Acquisition Date.  
* Available-for-Use Date.  
* Acquisition Cost.  
* Residual Value.  
* Useful Life.  
* Depreciation Method.  
* Asset Status.  
* Custodian.  
* Supporting Documents.  
Status aset:  
* Draft.  
* Planned.  
* Under Procurement.  
* Under Construction.  
* Ready for Use.  
* In Service.  
* Under Maintenance.  
* Idle.  
* Impaired.  
* Held for Sale.  
* Disposed.  
* Fully Depreciated.  
**3.3 Asset Acquisition Management**  
Fitur:  
* Asset Request.  
* Purchase Requisition.  
* Purchase Order Reference.  
* Vendor Reference.  
* Goods Receipt.  
* Invoice Reference.  
* Acquisition Cost.  
* Additional Acquisition Cost.  
* Asset Allocation.  
* Acquisition Approval.  
* Acquisition History.  
Komponen biaya perolehan:  
* Purchase Price.  
* Freight.  
* Installation.  
* Professional Fees.  
* Testing Costs.  
* Site Preparation.  
* Other Directly Attributable Costs.  
Sistem harus mendukung satu invoice untuk beberapa aset dan beberapa invoice untuk satu aset melalui allocation engine.  
**3.4 Asset Capitalization Management**  
Fitur:  
* Capitalization Request.  
* Capitalization Assessment.  
* Capitalization Threshold.  
* Asset Recognition.  
* Capitalization Date.  
* Available-for-Use Date.  
* Cost Allocation.  
* Capitalization Approval.  
* Capitalization Journal.  
* Capitalization Reversal.  
Capitalization harus mengikuti kebijakan akuntansi yang berlaku.  
Sistem tidak boleh otomatis mengkapitalisasi seluruh pengeluaran tanpa assessment.  
**3.5 Construction in Progress (CIP)**  
Fitur:  
* CIP Register.  
* Project Reference.  
* Project Budget.  
* Project Cost.  
* Material Cost.  
* Labor Cost.  
* Contractor Cost.  
* Overhead.  
* Project Progress.  
* Completion Status.  
* Capitalization Readiness.  
* CIP to Asset Transfer.  
Workflow:  
Project Creation → Budget Approval → Cost Collection → Progress Monitoring → Completion Assessment → Capitalization → Asset Recognition.  
**3.6 Component Accounting**  
Fitur:  
* Parent Asset.  
* Component Register.  
* Component Cost.  
* Component Useful Life.  
* Component Residual Value.  
* Component Depreciation.  
* Component Replacement.  
* Component Disposal.  
* Component History.  
Contoh:  
Mesin produksi Rp1 miliar terdiri dari:  

| Komponen         | Nilai      | Masa manfaat    |
| ---------------- | ---------- | --------------- |
| Main Engine      | Rp500 juta | 10 tahun        |
| Control Panel    | Rp200 juta | 5 tahun         |
| Cooling System   | Rp150 juta | 6 tahun         |
| Other Components | Rp150 juta | Sesuai estimasi |
  
Setiap komponen harus mempunyai jadwal penyusutan independen apabila memenuhi persyaratan component accounting.  
**3.7 Depreciation Management**  
Metode:  
* Straight Line.  
* Declining Balance.  
* Double Declining Balance.  
* Units of Production.  
* Component-Based Depreciation.  
* Configurable Depreciation.  
Fitur:  
* Depreciation Policy.  
* Useful Life.  
* Residual Value.  
* Depreciation Convention.  
* Depreciation Start Date.  
* Monthly Calculation.  
* Annual Calculation.  
* Depreciation Forecast.  
* Depreciation Schedule.  
* Accumulated Depreciation.  
* Net Book Value.  
* Depreciation Run.  
* Depreciation Approval.  
* Depreciation Posting.  
* Depreciation Reversal.  
* Depreciation Reconciliation.  
Sistem harus memperhatikan:  
* Perubahan estimasi.  
* Perubahan metode.  
* Asset improvement.  
* Component replacement.  
* Impairment.  
* Disposal.  
* Available-for-use date.  
* Partial period convention.  
**3.8 Asset Transfer Management**  
Fitur:  
* Interdepartmental Transfer.  
* Interbranch Transfer.  
* Intercompany Transfer.  
* Location Transfer.  
* Custodian Transfer.  
* Cost Center Transfer.  
* Asset Assignment.  
* Transfer Approval.  
* Transfer History.  
Perpindahan harus mencatat tanggal efektif dan histori pemegang tanggung jawab.  
Intercompany transfer harus memiliki perlakuan transaksi dan eliminasi yang sesuai kebijakan konsolidasi.  
**3.9 Asset Maintenance Management**  
Fitur:  
* Maintenance Request.  
* Preventive Maintenance.  
* Corrective Maintenance.  
* Predictive Maintenance.  
* Work Order.  
* Maintenance Schedule.  
* Spare Parts.  
* Labor Cost.  
* Repair Cost.  
* Maintenance Vendor.  
* Maintenance History.  
* Downtime.  
* Asset Condition.  
* Maintenance Budget.  
Analisis:  
* Maintenance Cost per Asset.  
* Maintenance Cost per Category.  
* Maintenance Cost Trend.  
* Repair Frequency.  
* Asset Downtime.  
* Maintenance vs Replacement.  
* Lifecycle Maintenance Cost.  
Bedakan maintenance expense dengan expenditure yang memenuhi kriteria kapitalisasi.  
**3.10 Physical Asset Verification**  
Fitur:  
* QR Scanning.  
* Barcode Scanning.  
* Mobile Verification.  
* Asset Photo.  
* Location Verification.  
* Custodian Confirmation.  
* Asset Condition Assessment.  
* Missing Asset Detection.  
* Unregistered Asset Detection.  
* Verification Approval.  
* Verification Reconciliation.  
Output:  
* Physical Asset Register.  
* Missing Asset Report.  
* Location Discrepancy.  
* Custodian Discrepancy.  
* Asset Condition Report.  
**3.11 Asset Revaluation**  
Fitur:  
* Revaluation Request.  
* Revaluation Date.  
* Fair Value.  
* Valuation Method.  
* Valuation Report.  
* Valuation Expert.  
* Revaluation Adjustment.  
* Revaluation Reserve.  
* Revaluation Journal.  
* Revaluation History.  
**3.12 Asset Impairment**  
Fitur:  
* Impairment Indicator.  
* Impairment Assessment.  
* Cash Generating Unit.  
* Value in Use.  
* Fair Value Less Costs of Disposal.  
* Recoverable Amount.  
* Impairment Loss.  
* Impairment Reversal Assessment.  
* Impairment Journal.  
**3.13 Asset Disposal**  
Fitur:  
* Sale.  
* Retirement.  
* Write-Off.  
* Donation.  
* Scrapping.  
* Disposal Request.  
* Disposal Approval.  
* Disposal Date.  
* Sale Proceeds.  
* Disposal Costs.  
* Gain/Loss Calculation.  
* Derecognition.  
* Disposal Journal.  
**3.14 Insurance Management**  
Fitur:  
* Insurance Register.  
* Insurance Provider.  
* Policy Number.  
* Insured Asset.  
* Coverage.  
* Premium.  
* Effective Date.  
* Expiry Date.  
* Claim Management.  
* Renewal Alert.  
* Insurance Document.  
  
**PART 4 — LEASE & CONTRACT INTELLIGENCE**  
**4.1 Lease Contract Management**  
Fitur:  
* Lease Contract Register.  
* Contract Number.  
* Lessor.  
* Lessee.  
* Contract Date.  
* Commencement Date.  
* Contract End Date.  
* Lease Term.  
* Payment Frequency.  
* Payment Schedule.  
* Renewal Options.  
* Termination Options.  
* Purchase Options.  
* Variable Payments.  
* Contract Amendments.  
* Contract Documents.  
* Contract Approval.  
* Expiration Notification.  
**4.2 Lease Identification Assessment**  
Sistem harus dapat mengevaluasi apakah suatu kontrak mengandung sewa berdasarkan ketentuan PSAK 116 / IFRS 16.  
Assessment:  
* Identified Asset.  
* Right to Obtain Economic Benefits.  
* Right to Direct the Use.  
* Supplier Substitution Rights.  
* Lease Component.  
* Non-Lease Component.  
* Practical Expedients.  
* Exemptions.  
Hasil:  
* Contains Lease.  
* Service Contract.  
* Mixed Contract.  
* Requires Manual Review.  
Keputusan klasifikasi harus dapat ditelusuri ke bukti dan persetujuan.  
**4.3 Lease Initial Measurement**  
Fitur:  
* Lease Term Assessment.  
* Lease Payment Assessment.  
* Discount Rate.  
* Incremental Borrowing Rate.  
* Implicit Rate.  
* Initial Lease Liability.  
* Initial ROU Asset.  
* Prepaid Lease Payments.  
* Lease Incentives.  
* Initial Direct Costs.  
* Restoration Obligations.  
**4.4 Lease Subsequent Measurement**  
Fitur:  
* Interest Expense.  
* Principal Reduction.  
* Lease Payment.  
* Lease Liability Balance.  
* ROU Depreciation.  
* Impairment.  
* Reassessment.  
* Modification.  
* Remeasurement.  
* Derecognition.  
**4.5 ROU Asset Management**  
Fitur:  
* ROU Register.  
* ROU Initial Value.  
* Accumulated Depreciation.  
* ROU Impairment.  
* ROU Carrying Amount.  
* ROU Depreciation Schedule.  
* ROU Modification.  
* ROU Disposal.  
**4.6 Lease Liability Management**  
Fitur:  
* Initial Liability.  
* Outstanding Liability.  
* Current Liability.  
* Non-Current Liability.  
* Interest Expense.  
* Principal Payment.  
* Lease Amortization.  
* Maturity Analysis.  
* Payment Forecast.  
* Modification History.  
**4.7 Lease Contract Intelligence**  
Fitur AI:  
* Contract Document Extraction.  
* Contract Date Recognition.  
* Payment Term Extraction.  
* Renewal Option Detection.  
* Termination Clause Detection.  
* Lease Clause Classification.  
* Payment Schedule Extraction.  
* Contract Risk Alerts.  
* Missing Information Detection.  
* Contract Expiration Prediction.  
Semua hasil ekstraksi AI harus melalui validasi manusia.  
  
**PART 5 — DUAL ACCOUNTING BOOK**  
**5.1 Accounting Book Architecture**  
Sistem wajib menyediakan:  
1. PSAK Book.  
2. IFRS Book.  
3. Fiscal Book.  
Masing-masing mempunyai:  
* Accounting Policies.  
* Asset Measurements.  
* Depreciation Schedule.  
* Carrying Amount.  
* Impairment Records.  
* Revaluation Records.  
* Lease Measurement.  
* Accounting Journal.  
* Reconciliation.  
**5.2 Accounting Policy Configuration**  
Konfigurasi:  
* Policy Name.  
* Standard.  
* Policy Version.  
* Effective Date.  
* Company Scope.  
* Asset Category.  
* Depreciation Rule.  
* Residual Value Rule.  
* Useful Life Rule.  
* Impairment Rule.  
* Revaluation Rule.  
* Lease Rule.  
Jangan hardcode seluruh accounting rules ke frontend.  
Gunakan versioned accounting policy dan calculation engine yang dapat diuji.  
**5.3 Dual Book Reconciliation**  
Output:  
* PSAK Carrying Amount.  
* IFRS Carrying Amount.  
* Fiscal Carrying Amount.  
* Depreciation Difference.  
* Impairment Difference.  
* Lease Measurement Difference.  
* Accounting Adjustment.  
* Deferred Tax Difference.  
* Reconciliation Status.  
Sistem harus membedakan perbedaan yang benar-benar berasal dari standar, estimasi, periode, dan konfigurasi.  
  
**PART 6 — ACCOUNTING ENGINE**  
**6.1 Accounting Event Architecture**  
Semua transaksi akuntansi harus menggunakan centralized accounting event architecture.  
Event:  
* Asset Acquisition.  
* Asset Capitalization.  
* Depreciation.  
* Asset Transfer.  
* Asset Impairment.  
* Asset Revaluation.  
* Asset Disposal.  
* Lease Initial Recognition.  
* Lease Interest.  
* Lease Payment.  
* ROU Depreciation.  
* Lease Modification.  
* Lease Remeasurement.  
Setiap event harus mempunyai:  
* Event ID.  
* Company.  
* Accounting Book.  
* Source Module.  
* Source Transaction.  
* Accounting Period.  
* Posting Date.  
* Event Type.  
* Transaction Currency.  
* Functional Currency.  
* Exchange Rate.  
* Approval Status.  
* Posting Status.  
**6.2 Journal Mapping**  
Contoh journal:  

| Event            | Debit                | Credit                         |
| ---------------- | -------------------- | ------------------------------ |
| Acquisition      | Fixed Asset / CIP    | AP / Cash                      |
| Capitalization   | Fixed Asset          | CIP                            |
| Depreciation     | Depreciation Expense | Accumulated Depreciation       |
| Impairment       | Impairment Loss      | Asset / Accumulated Impairment |
| Lease Initial    | ROU Asset            | Lease Liability                |
| Lease Interest   | Interest Expense     | Lease Liability                |
| Lease Payment    | Lease Liability      | Cash / AP                      |
| ROU Depreciation | Depreciation Expense | Accumulated ROU Depreciation   |
  
Disposal, revaluation, modification, dan transaksi kompleks harus menggunakan posting templates berbasis saldo aktual, bukan jurnal statis yang tidak memperhitungkan arah perubahan.  
**6.3 Journal Controls**  
* Debit = Credit.  
* No Duplicate Posting.  
* Immutable Posted Journal.  
* Period Lock.  
* Approval Required.  
* Reversal Authorization.  
* Source Traceability.  
* Dual Book Separation.  
* Idempotency.  
* Audit Logging.  
**6.4 Accounting Formula Engine**  
Semua formula harus berada pada centralized calculation service.  
Jangan membuat formula yang berbeda antara:  
* Dashboard.  
* Asset Detail.  
* Depreciation Report.  
* Journal Posting.  
* Financial Reporting.  
Seluruh modul harus memanggil sumber perhitungan yang sama.  
  
**PART 7 — FINANCIAL INTEGRATION**  
Sistem harus mempunyai adapter integration untuk:  
**7.1 General Ledger**  
* Journal Creation.  
* Journal Posting.  
* Account Mapping.  
* Period Control.  
* Reconciliation.  
* Reversal.  
* Financial Statements.  
**7.2 Accounts Payable**  
* Vendor Invoice.  
* Asset Invoice.  
* Lease Invoice.  
* Payment Reference.  
* Outstanding Payable.  
* Invoice Allocation.  
Hindari duplicate liability recognition.  
**7.3 Procurement**  
* Purchase Request.  
* Purchase Order.  
* Goods Receipt.  
* Vendor.  
* Procurement Cost.  
* CAPEX Commitment.  
**7.4 Cost Accounting**  
* Depreciation Allocation.  
* Maintenance Allocation.  
* Asset Cost Center.  
* Production Overhead.  
* Departmental Allocation.  
* Activity-Based Allocation.  
**7.5 Budget Management**  
* CAPEX Budget.  
* Budget Availability.  
* Budget Commitment.  
* Actual CAPEX.  
* Budget Variance.  
* CAPEX Forecast.  
**7.6 Tax Management**  
* Fiscal Depreciation.  
* Commercial-Fiscal Reconciliation.  
* Temporary Differences.  
* Deferred Tax Integration.  
* Tax Adjustment.  
**7.7 Financial Reporting**  
* Balance Sheet.  
* Income Statement.  
* Cash Flow.  
* Fixed Asset Notes.  
* Lease Notes.  
* Depreciation Disclosure.  
* Lease Maturity Disclosure.  
* CAPEX Reporting.  
  
**PART 8 — WORKFLOW & APPROVAL MANAGEMENT**  
**8.1 Configurable Workflow Engine**  
Workflow harus dapat dikonfigurasi berdasarkan:  
* Company.  
* Transaction Type.  
* Transaction Value.  
* Department.  
* Asset Category.  
* Approval Level.  
* Role.  
* Effective Date.  
**8.2 Approval Roles**  
* Requester.  
* Asset Accountant.  
* Lease Accountant.  
* Finance Reviewer.  
* Controller.  
* Finance Manager.  
* CFO.  
* Department Head.  
* Procurement Manager.  
* Maintenance Manager.  
* Internal Auditor.  
**8.3 Approval Workflows**  
Asset Acquisition:  
Request → Budget Validation → Approval → Procurement → Receipt → Invoice Verification → Capitalization → Posting.  
Depreciation:  
Period Selection → Calculation → Validation → Review → Approval → Journal Generation → Posting → Reconciliation.  
Lease:  
Contract Registration → Assessment → Review → Initial Measurement → Approval → Recognition → Schedule Generation.  
Disposal:  
Disposal Request → Asset Valuation → Approval → Disposal Execution → Derecognition → Posting.  
Setiap workflow wajib mendukung:  
* Maker-checker.  
* Rejection.  
* Resubmission.  
* Delegation.  
* Escalation.  
* Approval History.  
* Audit Trail.  
  
**PART 9 — DATABASE ARCHITECTURE**  
**9.1 Database Technology**  
Gunakan:  
* Supabase PostgreSQL.  
* Supabase Auth.  
* Supabase Storage.  
* PostgreSQL Functions.  
* Database Migrations.  
* Row Level Security.  
Gunakan UUID sebagai primary key.  
Gunakan NUMERIC / DECIMAL untuk angka keuangan.  
Jangan menggunakan floating point untuk nilai akuntansi.  
**9.2 Core Database Schema**  
**Organization**  
* organizations  
* companies  
* legal_entities  
* branches  
* departments  
* business_units  
* cost_centers  
* profit_centers  
* projects  
* locations  
**Accounting**  
* accounting_books  
* accounting_periods  
* accounting_policies  
* accounting_policy_versions  
* chart_of_accounts_mappings  
* accounting_events  
* journal_batches  
* journal_entries  
* journal_lines  
* account_mappings  
* reconciliation_runs  
**Assets**  
* asset_categories  
* asset_subcategories  
* assets  
* asset_components  
* asset_books  
* asset_book_values  
* asset_documents  
* asset_assignments  
* asset_status_history  
* asset_locations  
* asset_transfers  
**Acquisition**  
* asset_requests  
* asset_acquisitions  
* asset_acquisition_lines  
* asset_cost_components  
* asset_capitalizations  
* cip_projects  
* cip_transactions  
**Depreciation**  
* depreciation_methods  
* depreciation_runs  
* depreciation_schedules  
* depreciation_run_lines  
* depreciation_postings  
**Maintenance**  
* maintenance_requests  
* maintenance_work_orders  
* maintenance_schedules  
* maintenance_costs  
* maintenance_parts  
* asset_downtime_logs  
* asset_condition_assessments  
**Verification**  
* verification_runs  
* verification_results  
* verification_attachments  
**Impairment & Revaluation**  
* impairment_assessments  
* impairment_records  
* revaluation_assessments  
* revaluation_records  
**Disposal**  
* disposal_requests  
* disposal_transactions  
* disposal_costs  
**Lease**  
* lease_contracts  
* lease_assets  
* lease_components  
* lease_assessments  
* lease_payment_terms  
* lease_payments  
* lease_discount_rates  
* lease_measurements  
* rou_assets  
* lease_liabilities  
* lease_amortization_schedules  
* lease_modifications  
* lease_remeasurements  
* lease_disclosures  
**CAPEX**  
* capex_requests  
* capex_budgets  
* capex_commitments  
* capex_actuals  
* investment_assessments  
**Security**  
* user_profiles  
* organization_memberships  
* company_memberships  
* roles  
* permissions  
* role_permissions  
* approval_workflows  
* approval_requests  
* approval_actions  
* audit_logs  
**AI**  
* ai_insights  
* ai_predictions  
* ai_model_runs  
* ai_feedback  
* ai_evidence  
**Integration**  
* integration_configurations  
* integration_events  
* integration_logs  
* integration_mappings  
* idempotency_records  
Schema di atas adalah logical schema awal. Sebelum migration, periksa kebutuhan relasi, unique constraints, effective dating, dan normalisasi.  
Jangan membuat tabel redundan hanya untuk mengikuti daftar nama.  
**9.3 Database Design Rules**  
1. Foreign keys wajib untuk relasi.  
2. Unique constraints untuk nomor transaksi.  
3. Check constraints untuk nilai dan status.  
4. Index pada kolom pencarian dan relasi.  
5. Company ID wajib pada transaksi yang relevan.  
6. Accounting Book ID wajib pada measurement.  
7. Effective dates untuk kebijakan.  
8. Audit columns.  
9. RLS pada seluruh tabel sensitif.  
10. Posted accounting records immutable.  
11. Transactional consistency.  
12. Migration versioning.  
  
**PART 10 — ERD & DATA RELATIONSHIP**  
Buat ERD lengkap menggunakan Mermaid.  
Minimal relasi:  
```
erDiagram
    ORGANIZATIONS ||--o{ COMPANIES : contains
    COMPANIES ||--o{ ASSETS : owns
    COMPANIES ||--o{ ACCOUNTING_BOOKS : maintains
    ASSETS ||--o{ ASSET_COMPONENTS : contains
    ASSETS ||--o{ ASSET_BOOKS : measured_in
    ACCOUNTING_BOOKS ||--o{ ASSET_BOOKS : measures
    ASSET_BOOKS ||--o{ DEPRECIATION_SCHEDULES : generates
    ASSETS ||--o{ MAINTENANCE_WORK_ORDERS : receives
    ASSETS ||--o{ ASSET_TRANSFERS : moves
    ASSETS ||--o{ IMPAIRMENT_RECORDS : assessed
    ASSETS ||--o{ DISPOSAL_TRANSACTIONS : disposed
    COMPANIES ||--o{ LEASE_CONTRACTS : enters
    LEASE_CONTRACTS ||--o{ LEASE_ASSETS : identifies
    LEASE_CONTRACTS ||--o{ LEASE_MEASUREMENTS : measured
    LEASE_CONTRACTS ||--o{ ROU_ASSETS : creates
    LEASE_CONTRACTS ||--o{ LEASE_LIABILITIES : creates
    LEASE_LIABILITIES ||--o{ LEASE_AMORTIZATION_SCHEDULES : generates
    ACCOUNTING_BOOKS ||--o{ LEASE_MEASUREMENTS : measures
    COMPANIES ||--o{ ACCOUNTING_EVENTS : generates
    ACCOUNTING_EVENTS ||--o{ JOURNAL_ENTRIES : creates
    JOURNAL_ENTRIES ||--o{ JOURNAL_LINES : contains

```
Tambahkan ERD terpisah untuk:  
* Asset Lifecycle.  
* Depreciation.  
* Lease Accounting.  
* Accounting Posting.  
* Organization & Permissions.  
* CAPEX & Procurement.  
Semua diagram harus sesuai dengan schema yang benar-benar diimplementasikan.  
  
**PART 11 — APPLICATION ARCHITECTURE**  
**11.1 Frontend**  
Gunakan framework yang stabil dan kompatibel dengan Vercel.  
Rekomendasi default:  
* Next.js.  
* React.  
* TypeScript.  
* Tailwind CSS.  
* Reusable UI Component System.  
* Chart Library.  
* Form Validation.  
* Data Fetching Layer.  
Jika menggunakan framework lain, dokumentasikan alasannya.  
**11.2 Backend**  
Supabase sebagai platform backend:  
* PostgreSQL.  
* Auth.  
* Storage.  
* RLS.  
* SQL Functions.  
* Edge Functions jika dibutuhkan.  
Gunakan server-side API untuk proses yang membutuhkan otorisasi dan akses sensitif.  
**11.3 Backend Service Layer**  
Pisahkan:  
* Asset Service.  
* Acquisition Service.  
* Capitalization Service.  
* Depreciation Service.  
* Lease Service.  
* Accounting Service.  
* Maintenance Service.  
* CAPEX Service.  
* Reporting Service.  
* AI Service.  
* Notification Service.  
**11.4 Calculation Layer**  
Pisahkan:  
* Depreciation Calculator.  
* Lease PV Calculator.  
* Lease Amortization Calculator.  
* Impairment Calculator.  
* Disposal Calculator.  
* Revaluation Calculator.  
* CAPEX Analysis Calculator.  
**11.5 Integration Layer**  
Semua external integrations harus menggunakan adapter.  
Jangan menempatkan API key atau secret dalam frontend.  
  
**PART 12 — UI/UX DESIGN SYSTEM**  
**12.1 Design Direction**  
Desain yang direkomendasikan:  
Modern Enterprise Finance Terminal.  
Karakteristik:  
* Professional.  
* Minimalist.  
* Data-rich.  
* Dark-first.  
* High readability.  
* Consistent financial color semantics.  
* Responsive.  
**12.2 Design Tokens**  

| Element      | Recommendation     |
| ------------ | ------------------ |
| Primary      | Navy / Indigo      |
| Accent       | Electric Blue      |
| Positive     | Emerald            |
| Negative     | Red                |
| Warning      | Amber              |
| Background   | Dark Slate         |
| Surface      | Dark Blue Gray     |
| Text         | White / Slate      |
| Font         | Inter              |
| Numeric Font | JetBrains Mono     |
| Radius       | 10–14px            |
| Layout       | Enterprise Sidebar |
  
**12.3 Main Navigation**  
1. Executive Dashboard.  
2. Organization.  
3. Asset Management.  
4. Acquisition & Capitalization.  
5. Construction in Progress.  
6. Component Accounting.  
7. Depreciation.  
8. Asset Operations.  
9. Maintenance.  
10. Physical Verification.  
11. Impairment & Revaluation.  
12. Disposal.  
13. Lease Management.  
14. CAPEX.  
15. Accounting & Posting.  
16. Analytics.  
17. AI Intelligence.  
18. Reports.  
19. Administration.  
**12.4 Dashboard Design**  
Setiap dashboard harus memiliki:  
* KPI Cards.  
* Trend Charts.  
* Comparison Charts.  
* Distribution Charts.  
* Alert Center.  
* Filter Panel.  
* Drill-down.  
* Export.  
* Period Comparison.  
**12.5 Charts**  
Gunakan:  
* Line Chart.  
* Area Chart.  
* Bar Chart.  
* Stacked Bar.  
* Donut Chart.  
* Waterfall Chart.  
* Heatmap.  
* Scatter Plot.  
* Aging Chart.  
* Maturity Profile.  
Chart harus menggunakan data aktual dari database.  
Jangan menggunakan random data atau dummy data pada production dashboard.  
  
**PART 13 — EXECUTIVE DASHBOARD**  
**13.1 Asset Executive Dashboard**  
KPI:  
* Total Asset Cost.  
* Total Net Book Value.  
* Accumulated Depreciation.  
* Current Period Depreciation.  
* Total ROU Asset.  
* Total Lease Liability.  
* Total CAPEX.  
* Total Maintenance Cost.  
Charts:  
* Asset Value Trend.  
* Asset Portfolio by Category.  
* Depreciation Trend.  
* Asset Age Distribution.  
* Asset Condition.  
* Asset Location.  
* Asset Utilization.  
* CAPEX Actual vs Budget.  
**13.2 Lease Dashboard**  
KPI:  
* Active Lease Contracts.  
* Total ROU Asset.  
* Total Lease Liability.  
* Current Lease Liability.  
* Non-Current Lease Liability.  
* Period Interest Expense.  
* Period Lease Payment.  
* Expiring Contracts.  
Charts:  
* ROU Value Trend.  
* Lease Liability Trend.  
* Lease Maturity Profile.  
* Lease Payment Forecast.  
* Interest Expense Trend.  
* Contract Expiration Timeline.  
**13.3 Asset Operations Dashboard**  
KPI:  
* Total Active Assets.  
* Under Maintenance.  
* Idle Assets.  
* Asset Availability.  
* Total Downtime.  
* Maintenance Cost.  
* Overdue Verification.  
* Missing Assets.  
**13.4 CAPEX Dashboard**  
KPI:  
* CAPEX Budget.  
* Approved CAPEX.  
* Committed CAPEX.  
* Actual CAPEX.  
* Remaining Budget.  
* Forecast CAPEX.  
Charts:  
* Budget vs Actual.  
* CAPEX by Company.  
* CAPEX by Category.  
* Investment Pipeline.  
* Project Progress.  
  
**PART 14 — AI ANALYST & PREDICTIVE ANALYTICS**  
**14.1 AI Modules**  
1. Asset Financial Analyst.  
2. Depreciation Analyst.  
3. Lease Financial Analyst.  
4. Contract Intelligence.  
5. Asset Utilization Analyst.  
6. Maintenance Predictor.  
7. Cost Detective.  
8. Asset Risk Detector.  
9. CAPEX Intelligence.  
10. Replacement Intelligence.  
11. Executive AI Briefing.  
**14.2 AI Reasoning Framework**  
Semua analisis menggunakan:  
WHAT: Apa yang terjadi?  
SO WHAT: Apa dampaknya terhadap keuangan dan operasional?  
WHY: Apa penyebab yang ditemukan dari data?  
NOW WHAT: Apa tindakan yang dapat dipertimbangkan?  
**14.3 Predictive Analytics**  
Model:  
* Time Series Forecasting.  
* Regression.  
* Classification.  
* Anomaly Detection.  
* Survival Analysis.  
* Predictive Maintenance.  
* Asset Failure Prediction.  
* Cost Forecasting.  
Gunakan rule-based analysis jika data historis belum mencukupi.  
Jangan mengklaim akurasi model tanpa pengujian.  
**14.4 AI Governance**  
AI tidak boleh:  
* Mengubah nilai buku.  
* Melakukan journal posting.  
* Mengubah accounting policy.  
* Menghapus transaksi.  
* Mengubah kontrak.  
* Melakukan approval.  
AI dapat:  
* Menghasilkan insight.  
* Mendeteksi anomali.  
* Menghasilkan forecast.  
* Mengusulkan tindakan.  
* Menyusun draft laporan.  
Setiap rekomendasi harus memiliki evidence, timestamp, confidence, dan human approval jika berdampak pada proses akuntansi.  
  
**PART 15 — REPORTING ENGINE**  
**15.1 Fixed Asset Reports**  
1. Fixed Asset Register.  
2. Asset Movement Report.  
3. Asset Acquisition Report.  
4. Capitalization Report.  
5. CIP Report.  
6. Component Asset Register.  
7. Depreciation Schedule.  
8. Accumulated Depreciation.  
9. Net Book Value.  
10. Asset Transfer.  
11. Maintenance Cost.  
12. Asset Verification.  
13. Impairment Report.  
14. Revaluation Report.  
15. Disposal Report.  
16. Asset Insurance.  
17. Asset Utilization.  
18. Asset Lifecycle Cost.  
**15.2 Lease Reports**  
1. Lease Contract Register.  
2. Lease Assessment Report.  
3. ROU Asset Register.  
4. Lease Liability Schedule.  
5. Lease Amortization Schedule.  
6. Lease Payment Forecast.  
7. Interest Expense.  
8. Lease Maturity Analysis.  
9. Lease Modification.  
10. Lease Disclosure.  
**15.3 Accounting Reports**  
1. PSAK Book.  
2. IFRS Book.  
3. Fiscal Book.  
4. Dual Book Reconciliation.  
5. Depreciation Difference.  
6. Lease Accounting Difference.  
7. Accounting Journal.  
8. GL Reconciliation.  
9. CAPEX vs Budget.  
10. Financial Statement Supporting Schedules.  
**15.4 Export**  
Format:  
* PDF.  
* Excel.  
* CSV.  
Semua report harus:  
* Mempunyai report parameters.  
* Memiliki timestamp.  
* Memiliki company information.  
* Memiliki accounting book.  
* Memiliki period.  
* Memiliki currency.  
* Mempunyai source traceability.  
  
**PART 16 — SECURITY & INTERNAL CONTROL**  
**16.1 Authentication**  
* Supabase Auth.  
* Email & Password.  
* MFA where available.  
* Password Recovery.  
* Session Management.  
* User Deactivation.  
**16.2 RBAC**  
Roles:  
* Super Admin.  
* Holding Admin.  
* Company Admin.  
* CFO.  
* Controller.  
* Asset Accountant.  
* Lease Accountant.  
* Finance Reviewer.  
* Maintenance Manager.  
* Procurement Manager.  
* Tax Manager.  
* Internal Auditor.  
* Viewer.  
**16.3 Row Level Security**  
Setiap tabel sensitif harus mempunyai RLS.  
Scope:  
* Organization.  
* Company.  
* Branch.  
* Department.  
* Role.  
* Accounting Book.  
Uji RLS dari sisi database dan API, bukan hanya frontend.  
**16.4 Audit Trail**  
Simpan:  
* User ID.  
* Action.  
* Entity.  
* Record ID.  
* Before Value.  
* After Value.  
* Timestamp.  
* Reason.  
* Approval Reference.  
Audit log tidak boleh dapat diubah oleh pengguna biasa.  
**16.5 Internal Controls**  
* Maker-checker.  
* Segregation of Duties.  
* Approval Matrix.  
* Posting Authorization.  
* Period Lock.  
* Immutable Journals.  
* Duplicate Detection.  
* Audit Trail.  
* Reconciliation.  
  
**PART 17 — NON-FUNCTIONAL REQUIREMENTS**  

| Category        | Requirement                      |
| --------------- | -------------------------------- |
| Performance     | Efficient queries and pagination |
| Security        | RBAC and PostgreSQL RLS          |
| Reliability     | Transaction-safe operations      |
| Scalability     | Multi-company architecture       |
| Maintainability | Modular code                     |
| Availability    | Production-ready deployment      |
| Usability       | Responsive interface             |
| Data Integrity  | Constraints and reconciliation   |
| Auditability    | Immutable financial records      |
| Extensibility   | Modular APIs                     |
| Compatibility   | Modern web browsers              |
| Backup          | Database backup strategy         |
| Observability   | Logs and error monitoring        |
  
Additional requirements:  
* Use pagination for large datasets.  
* Avoid N+1 queries.  
* Use database indexes.  
* Use background processing for heavy jobs.  
* Implement retry and idempotency.  
* Prevent race conditions in posting.  
* Use atomic transactions.  
* Use decimal arithmetic.  
* Keep production and test environments separate.  
  
**PART 18 — TESTING STRATEGY**  
**18.1 Unit Testing**  
Test:  
* Depreciation formulas.  
* Lease PV.  
* Lease amortization.  
* Residual value.  
* Useful life.  
* Impairment.  
* Disposal gain/loss.  
* Journal balancing.  
* CAPEX variance.  
**18.2 Integration Testing**  
Test:  
* Asset to depreciation.  
* Asset to GL.  
* Lease to GL.  
* AP to acquisition.  
* Procurement to capitalization.  
* Maintenance to cost accounting.  
* Fiscal book to reconciliation.  
**18.3 Security Testing**  
Test:  
* Unauthorized access.  
* Company data isolation.  
* Role permissions.  
* API access.  
* RLS policies.  
* Secret exposure.  
* Privilege escalation.  
**18.4 End-to-End Testing**  
Test complete user journeys:  
* Asset Acquisition.  
* Asset Capitalization.  
* Depreciation Run.  
* Asset Transfer.  
* Maintenance.  
* Asset Disposal.  
* Lease Registration.  
* Lease Initial Recognition.  
* Lease Payment.  
* Lease Modification.  
* Reporting.  
**18.5 Accounting Test Cases**  
**Test 1 — Straight Line Depreciation**  
Input:  
* Cost: Rp500.000.000.  
* Residual: Rp50.000.000.  
* Useful Life: 5 years.  
Expected:  
* Annual Depreciation: Rp90.000.000.  
* Monthly Depreciation: Rp7.500.000.  
* End of Year 1 NBV: Rp410.000.000.  
**Test 2 — Dual Book**  
Input:  
* Cost: Rp500.000.000.  
* Residual: Rp50.000.000.  
* PSAK Life: 5 years.  
* IFRS Life: 6 years.  
Expected:  
* PSAK: Rp90.000.000/year.  
* IFRS: Rp75.000.000/year.  
**Test 3 — Lease PV**  
Input:  
* Annual Payment: Rp100.000.000.  
* Lease Term: 5 years.  
* Discount Rate: 10%.  
* Payment at End of Year.  
Expected:  
* Initial Liability: approximately Rp379.079.000.  
* Year 1 Interest: approximately Rp37.908.000.  
* Year 1 Principal Reduction: approximately Rp62.092.000.  
**Test 4 — Journal Posting**  
Expected:  
* Debit = Credit.  
* No duplicate journal.  
* Correct accounting book.  
* Correct accounting period.  
* Valid source transaction.  
**Test 5 — Multi-Company**  
Expected:  
* Company A cannot access Company B without authorization.  
* Holding can access authorized subsidiaries.  
* No data leakage through reports, exports, or API.  
  
**PART 19 — DEVELOPMENT ROADMAP: 12 PHASES**  
Development wajib menggunakan sistem bertahap dengan audit sebelum coding.  
Setiap phase harus mempunyai Feature Availability Audit dan Phase Acceptance Gate.  
**PHASE 0 — PROJECT DISCOVERY & REQUIREMENTS VALIDATION**  
Objective:  
Memastikan kebutuhan, ruang lingkup, dan keputusan arsitektur sebelum development.  
Tasks:  
* Confirm Product Scope.  
* Confirm Organization Architecture.  
* Confirm Accounting Standards.  
* Confirm Functional Requirements.  
* Confirm Non-Functional Requirements.  
* Define User Roles.  
* Define Approval Structure.  
* Define Data Ownership.  
* Define Integration Boundaries.  
* Define Reporting Requirements.  
* Define Security Requirements.  
Deliverables:  
* Final PRD.  
* Product Scope Matrix.  
* Business Requirements.  
* User Role Matrix.  
* System Architecture Proposal.  
* Risk Register.  
* Development Backlog.  
Phase Gate:  
* Product scope approved.   
* PRD documented.   
* Business rules identified.   
* Requirements traceability established.   
**PHASE 1 — FOUNDATION & ARCHITECTURE**  
Objective:  
Membangun fondasi aplikasi.  
Tasks:  
* Initialize Project.  
* Configure Framework.  
* Configure TypeScript.  
* Configure UI System.  
* Configure Supabase.  
* Configure Environment Variables.  
* Configure Vercel.  
* Configure Authentication.  
* Configure Database Connection.  
* Configure Error Handling.  
* Configure Logging.  
* Configure Deployment Pipeline.  
Deliverables:  
* Working Web Application.  
* Database Connection.  
* Authentication.  
* Basic Navigation.  
* Deployment Setup.  
* Architecture Documentation.  
Phase Gate:  
* Application runs.   
* Database connected.   
* Authentication works.   
* Environment configuration valid.   
* Deployment succeeds.   
* No critical build errors.   
**PHASE 2 — MULTI-COMPANY & SECURITY FOUNDATION**  
Objective:  
Membangun struktur organisasi dan pengamanan data.  
Tasks:  
* Organization.  
* Holding.  
* Company.  
* Legal Entity.  
* Branch.  
* Department.  
* Cost Center.  
* Profit Center.  
* Location.  
* Accounting Calendar.  
* Accounting Period.  
* Accounting Books.  
* User Membership.  
* RBAC.  
* RLS.  
* Audit Trail.  
Deliverables:  
* Organization Management.  
* User Management.  
* Permission Management.  
* Multi-Company Architecture.  
* Security Test Results.  
Phase Gate:  
* Organization CRUD active.   
* Company CRUD active.   
* Holding relationship active.   
* Roles active.   
* Permissions active.   
* RLS tested.   
* Company isolation verified.   
* Audit logs working.   
**PHASE 3 — ASSET MASTER & ACQUISITION**  
Objective:  
Membangun register dan proses perolehan aset.  
Tasks:  
* Asset Categories.  
* Asset Register.  
* Asset Classification.  
* Asset Numbering.  
* Asset Documents.  
* Asset Locations.  
* Asset Assignment.  
* Asset Acquisition.  
* Vendor Reference.  
* Purchase Order Reference.  
* Invoice Reference.  
* Acquisition Cost Allocation.  
* Capitalization Assessment.  
Deliverables:  
* Asset Management.  
* Acquisition Module.  
* Asset Detail Profile.  
* Acquisition Report.  
Phase Gate:  
* Asset CRUD active.   
* Asset numbering works.   
* Asset categories active.   
* Acquisition works.   
* Cost allocation works.   
* Documents upload works.   
* Asset history works.   
* Reports use actual database data.   
**PHASE 4 — CIP & COMPONENT ACCOUNTING**  
Objective:  
Membangun pengelolaan aset dalam pembangunan dan komponen aset.  
Tasks:  
* CIP Register.  
* Project Cost Collection.  
* CIP Budget.  
* CIP Progress.  
* CIP Capitalization.  
* Parent Asset.  
* Component Register.  
* Component Cost Allocation.  
* Component Useful Life.  
* Component Replacement.  
Deliverables:  
* CIP Management.  
* Component Accounting.  
* CIP Transfer Workflow.  
Phase Gate:  
* CIP CRUD active.   
* CIP cost allocation works.   
* CIP to Asset transfer works.   
* Parent-child asset relationship works.   
* Component accounting data works.   
* Component replacement traceable.   
**PHASE 5 — DEPRECIATION & DUAL ACCOUNTING ENGINE**  
Objective:  
Membangun calculation engine utama.  
Tasks:  
* Depreciation Policy.  
* Multiple Methods.  
* Depreciation Schedule.  
* Monthly Calculation.  
* Annual Calculation.  
* Component Depreciation.  
* PSAK Book.  
* IFRS Book.  
* Fiscal Book.  
* Calculation Preview.  
* Calculation Validation.  
* Depreciation Approval.  
* Depreciation Posting.  
* Reconciliation.  
Deliverables:  
* Depreciation Engine.  
* Dual Book Engine.  
* Fiscal Book Engine.  
* Depreciation Dashboard.  
* Depreciation Reports.  
Phase Gate:  
* Straight Line works.   
* Declining Balance works.   
* Units of Production works.   
* Component depreciation works.   
* PSAK calculation active.   
* IFRS calculation active.   
* Fiscal calculation active.   
* Dual Book reconciliation works.   
* Depreciation schedules correct.   
* Posting balances.   
* No duplicate postings.   
**Critical Gate:** Fase ini harus lulus seluruh accounting calculation tests sebelum dilanjutkan ke transaksi produksi.  
**PHASE 6 — ASSET LIFECYCLE OPERATIONS**  
Objective:  
Membangun pengelolaan operasional aset.  
Tasks:  
* Asset Transfer.  
* Asset Assignment.  
* Maintenance Request.  
* Preventive Maintenance.  
* Corrective Maintenance.  
* Work Orders.  
* Maintenance Cost.  
* Asset Condition.  
* Physical Verification.  
* QR / Barcode.  
* Insurance.  
* Impairment.  
* Revaluation.  
* Disposal.  
Deliverables:  
* Asset Operations.  
* Maintenance Module.  
* Verification Module.  
* Impairment Module.  
* Revaluation Module.  
* Disposal Module.  
Phase Gate:  
* Transfer workflow active.   
* Maintenance workflow active.   
* Cost recording works.   
* Physical verification active.   
* QR scanning works.   
* Impairment assessment works.   
* Revaluation works.   
* Disposal works.   
* Journal effects validated.   
**PHASE 7 — LEASE CONTRACT & CONTRACT INTELLIGENCE**  
Objective:  
Membangun contract management.  
Tasks:  
* Lease Contract Register.  
* Lessor Management.  
* Lessee Management.  
* Contract Documents.  
* Contract Classification.  
* Lease vs Service Assessment.  
* Identified Asset.  
* Lease Components.  
* Lease Term.  
* Renewal Options.  
* Termination Options.  
* Contract Alerts.  
* Contract Approval.  
* Document Extraction.  
Deliverables:  
* Lease Contract Management.  
* Contract Assessment.  
* Contract Intelligence.  
* Contract Alert System.  
Phase Gate:  
* Contract CRUD active.   
* Document upload works.   
* Contract dates valid.   
* Lease assessment works.   
* Lease components recorded.   
* Approval works.   
* Alerts work.   
* AI extraction validated by human.   
**PHASE 8 — LEASE ACCOUNTING ENGINE**  
Objective:  
Membangun perhitungan ROU dan Lease Liability.  
Tasks:  
* Discount Rate.  
* Lease Payment Schedule.  
* Present Value Engine.  
* Initial Liability.  
* ROU Initial Measurement.  
* Interest Calculation.  
* Principal Reduction.  
* ROU Depreciation.  
* Liability Schedule.  
* Lease Modification.  
* Remeasurement.  
* Partial Termination.  
* Full Termination.  
* Current / Non-Current Classification.  
* Lease Disclosure.  
* PSAK / IFRS Book Separation.  
Deliverables:  
* Lease Measurement Engine.  
* ROU Asset Management.  
* Lease Liability Management.  
* Lease Amortization Schedule.  
* Lease Accounting Reports.  
Phase Gate:  
* Initial measurement works.   
* Payment schedules work.   
* Interest calculation works.   
* Principal reduction works.   
* ROU depreciation works.   
* Modification works.   
* Remeasurement works.   
* Termination works.   
* Dual Book measurement works.   
* Lease schedules reconcile.   
* Journal posting balances.   
**Critical Gate:** Lease Accounting Engine wajib lulus pengujian seluruh skenario pembayaran dan modifikasi sebelum digunakan untuk pencatatan aktual.  
**PHASE 9 — FINANCIAL INTEGRATION**  
Objective:  
Menghubungkan transaksi aset dan lease dengan sistem keuangan.  
Tasks:  
* General Ledger Mapping.  
* Journal Generation.  
* Journal Posting.  
* AP Integration.  
* Procurement Integration.  
* Cost Accounting Integration.  
* Budget Integration.  
* Tax Integration.  
* Financial Reporting Integration.  
* Reconciliation.  
* Integration Logs.  
* Retry Mechanism.  
Deliverables:  
* Financial Integration Layer.  
* Journal Posting Engine.  
* Reconciliation Dashboard.  
* Integration Error Monitoring.  
Phase Gate:  
* GL mapping active.   
* Journal generation active.   
* Posting works.   
* AP integration works.   
* Procurement integration works.   
* Cost integration works.   
* Budget integration works.   
* Tax integration works.   
* Financial reporting integration works.   
* Reconciliation passes.   
**PHASE 10 — EXECUTIVE DASHBOARD & REPORTING**  
Objective:  
Membangun tampilan analitik dan laporan enterprise.  
Tasks:  
* Executive Dashboard.  
* Asset Analytics.  
* Depreciation Analytics.  
* Lease Dashboard.  
* Maintenance Dashboard.  
* CAPEX Dashboard.  
* Asset Utilization.  
* Dual Book Reconciliation Dashboard.  
* Reporting Engine.  
* PDF Export.  
* Excel Export.  
* CSV Export.  
* Advanced Filters.  
* Drill-Down.  
Deliverables:  
* Executive Dashboard.  
* Operational Dashboards.  
* Financial Reports.  
* Analytics Reports.  
* Export Engine.  
Phase Gate:  
* KPI calculations validated.   
* Charts use actual database.   
* Filters work.   
* Drill-down works.   
* PDF export works.   
* Excel export works.   
* CSV export works.   
* Company-level reporting works.   
* Dual Book reporting works.   
**PHASE 11 — AI ANALYST & PREDICTIVE ANALYTICS**  
Objective:  
Membangun kecerdasan analitik.  
Tasks:  
* AI Provider Abstraction.  
* AI Asset Analyst.  
* AI Depreciation Analyst.  
* AI Lease Analyst.  
* AI Contract Intelligence.  
* AI Maintenance Predictor.  
* AI Cost Detective.  
* Asset Risk Detection.  
* Asset Replacement Analysis.  
* CAPEX Intelligence.  
* Executive Briefing.  
* Evidence Traceability.  
* AI Confidence.  
* Feedback Loop.  
Deliverables:  
* AI Intelligence Dashboard.  
* AI Insight Engine.  
* Predictive Analytics.  
* Recommendation Engine.  
Phase Gate:  
* AI connection active.   
* AI outputs grounded in database.   
* Evidence displayed.   
* AI assumptions identified.   
* Prediction confidence available.   
* Human approval maintained.   
* AI cannot directly post accounting journals.   
* AI output can be audited.   
**PHASE 12 — FINAL VALIDATION & PRODUCTION RELEASE**  
Objective:  
Memastikan keseluruhan aplikasi stabil dan siap digunakan.  
Tasks:  
* Full Regression Testing.  
* Accounting Validation.  
* Database Integrity.  
* RLS Security Testing.  
* Performance Testing.  
* E2E Testing.  
* UAT.  
* Error Resolution.  
* Documentation.  
* Backup Strategy.  
* Production Configuration.  
* Vercel Deployment.  
* Supabase Production Validation.  
* Monitoring.  
* Release Management.  
Deliverables:  
* Production Application.  
* UAT Report.  
* Security Report.  
* Accounting Validation Report.  
* Deployment Documentation.  
* Final Release Checklist.  
Phase Gate:  
* All critical modules active.   
* No critical accounting errors.   
* No critical security issues.   
* No duplicate posting.   
* RLS verified.   
* Regression tests passed.   
* UAT approved.   
* Production build successful.   
* Deployment successful.   
* Backup and recovery documented.   
* User documentation available.   
  
**PART 20 — FEATURE AVAILABILITY AUDIT SYSTEM**  
Bagian ini WAJIB diimplementasikan sebagai mekanisme kontrol pengembangan.  
Tujuannya adalah memastikan setiap fase dapat diperiksa apakah fitur sudah tersedia, baru dibuat, sudah aktif, atau belum berfungsi.  
**20.1 Feature Status Classification**  
Gunakan status berikut untuk seluruh fitur:  

| Status               | Definition                                  |
| -------------------- | ------------------------------------------- |
| NOT_STARTED          | Belum diperiksa atau dikerjakan             |
| NOT_AVAILABLE        | Fitur belum tersedia                        |
| EXISTING_INACTIVE    | Sudah tersedia tetapi belum aktif           |
| EXISTING_PARTIAL     | Implementasi sudah ada tetapi belum lengkap |
| IMPLEMENTED_INACTIVE | Sudah dibuat tetapi belum diaktifkan        |
| ACTIVE_UNVERIFIED    | Sudah aktif tetapi belum lulus verifikasi   |
| ACTIVE_VERIFIED      | Aktif dan lulus pengujian                   |
| BLOCKED              | Terhambat dependency atau masalah teknis    |
| DEPRECATED           | Tidak lagi direkomendasikan                 |
| FAILED               | Sudah diuji tetapi gagal                    |
  
Jangan menganggap keberadaan halaman UI sebagai bukti bahwa fitur sudah aktif.  
**20.2 Feature Availability Assessment**  
Untuk setiap fitur, periksa:  
1. Apakah UI sudah tersedia?  
2. Apakah database table sudah tersedia?  
3. Apakah migration sudah diterapkan?  
4. Apakah API sudah tersedia?  
5. Apakah business logic sudah tersedia?  
6. Apakah validasi sudah tersedia?  
7. Apakah authentication sudah berjalan?  
8. Apakah authorization sudah berjalan?  
9. Apakah RLS sudah benar?  
10. Apakah fitur terhubung dengan data aktual?  
11. Apakah workflow sudah berjalan?  
12. Apakah accounting calculation sudah benar?  
13. Apakah audit trail tersedia?  
14. Apakah error handling tersedia?  
15. Apakah unit test lulus?  
16. Apakah integration test lulus?  
17. Apakah E2E test lulus?  
18. Apakah fitur sudah aktif di environment target?  
**20.3 Feature Inventory Matrix**  
Setiap phase wajib menghasilkan tabel:  

| ID | Feature | UI | DB | API | Logic | Security | Test | Status |
| ------ | ----------------- | -- | -- | --- | ----- | -------- | ---- | ----------- |
| FA-001 | Asset Register | - | - | - | - | - | - | NOT_STARTED |
| FA-002 | Asset Category | - | - | - | - | - | - | NOT_STARTED |
| FA-003 | Asset Acquisition | - | - | - | - | - | - | NOT_STARTED |
| FA-004 | Capitalization | - | - | - | - | - | - | NOT_STARTED |
| FA-005 | Depreciation | - | - | - | - | - | - | NOT_STARTED |
  
Gunakan tanda:  
* PASS.  
* FAIL.  
* PARTIAL.  
* N/A.  
* NOT_TESTED.  
Status awal dalam tabel hanya template. Coding agent harus melakukan audit dan mengisi hasil berdasarkan repository dan environment aktual.  
**20.4 Feature Registry Database**  
Buat database registry:  
Table: feature_registry  
Fields:  
* id.  
* feature_code.  
* feature_name.  
* module_name.  
* phase_number.  
* description.  
* ui_status.  
* database_status.  
* api_status.  
* business_logic_status.  
* security_status.  
* test_status.  
* activation_status.  
* overall_status.  
* dependencies.  
* implementation_version.  
* last_audit_date.  
* last_test_date.  
* responsible_role.  
* notes.  
Table: phase_registry  
Fields:  
* id.  
* phase_number.  
* phase_name.  
* objective.  
* phase_status.  
* completion_percentage.  
* total_features.  
* active_features.  
* verified_features.  
* blocked_features.  
* failed_features.  
* start_date.  
* completion_date.  
* approval_status.  
* last_audit_date.  
Table: feature_audit_history  
Fields:  
* id.  
* feature_id.  
* audit_date.  
* previous_status.  
* new_status.  
* findings.  
* evidence.  
* auditor_id.  
* action_taken.  
Table: phase_gate_results  
Fields:  
* id.  
* phase_id.  
* gate_name.  
* requirement.  
* result.  
* evidence.  
* blocker.  
* approved_by.  
* approved_at.  
**20.5 Feature Activation Control**  
Setiap fitur mempunyai status aktivasi tersendiri.  
Contoh:  
Asset Register:  
* Database ready.  
* API ready.  
* UI ready.  
* Permission ready.  
* Test passed.  
* Activation enabled.  
Hanya setelah seluruh prasyarat dipenuhi fitur boleh diberi status ACTIVE_VERIFIED.  
Gunakan feature flags jika fitur membutuhkan controlled rollout.  
Feature flag bukan pengganti authorization.  
Jangan mengaktifkan fitur yang belum mempunyai database validation, authorization, atau testing yang sesuai.  
**20.6 Phase Completion Calculation**  
Gunakan formula:  
Completion Percentage:  
Verified Feature Count / Total Required Feature Count × 100%.  
Tetapi persentase tidak boleh menjadi satu-satunya indikator kelulusan.  
Aturan:  
* Semua critical features wajib ACTIVE_VERIFIED.  
* Tidak boleh ada critical security failure.  
* Tidak boleh ada critical accounting failure.  
* Tidak boleh ada unresolved data integrity issue.  
* Tidak boleh ada blocker kritis.  
* Approval phase harus diberikan oleh reviewer yang berwenang.  
Phase tidak boleh dinyatakan COMPLETE hanya karena progress mencapai 100% secara administratif.  
**20.7 Phase Dashboard**  
Buat halaman:  
**Development Progress & Feature Availability**  
KPI:  
* Total Phases.  
* Completed Phases.  
* In Progress.  
* Not Started.  
* Blocked Phases.  
* Total Features.  
* Active Features.  
* Verified Features.  
* Inactive Features.  
* Failed Tests.  
Charts:  
* Phase Completion.  
* Feature Status Distribution.  
* Testing Pass Rate.  
* Module Activation.  
* Open Issues.  
* Critical Blockers.  
Tabel:  

| Phase   | Features | Active  | Verified | Blocked | Progress | Status  |
| ------- | -------- | ------- | -------- | ------- | -------- | ------- |
| Phase 1 | Dynamic  | Dynamic | Dynamic  | Dynamic | Dynamic  | Dynamic |
| Phase 2 | Dynamic  | Dynamic | Dynamic  | Dynamic | Dynamic  | Dynamic |
| Phase 3 | Dynamic  | Dynamic | Dynamic  | Dynamic | Dynamic  | Dynamic |
  
Semua angka harus membaca database registry.  
**20.8 Phase Audit Report**  
Setiap phase harus menghasilkan laporan:  
1. Phase Objective.  
2. Features Audited.  
3. Existing Features.  
4. Missing Features.  
5. Partial Features.  
6. Inactive Features.  
7. Active Verified Features.  
8. Failed Tests.  
9. Security Findings.  
10. Accounting Findings.  
11. Database Findings.  
12. API Findings.  
13. Dependencies.  
14. Blockers.  
15. Files Changed.  
16. Migrations Applied.  
17. Test Results.  
18. Activation Results.  
19. Completion Recommendation.  
  
**PART 21 — MASTER CODING AGENT EXECUTION RULES**  
Gunakan instruksi berikut pada seluruh fase pengembangan.  
**21.1 Audit Before Coding**  
Sebelum menulis kode:  
* Periksa existing files.  
* Periksa existing components.  
* Periksa existing database.  
* Periksa existing API.  
* Periksa dependencies.  
* Periksa existing features.  
* Periksa existing test coverage.  
Jangan membuat ulang sesuatu yang sudah tersedia dan berfungsi.  
**21.2 Implement Existing Features First**  
Jika fitur:  
* Sudah aktif dan benar: pertahankan.  
* Sudah ada tetapi tidak aktif: analisis dan aktifkan secara aman.  
* Sudah ada tetapi parsial: lengkapi.  
* Belum tersedia: implementasikan.  
* Gagal diuji: perbaiki.  
* Konflik dengan fitur lain: selesaikan dependency terlebih dahulu.  
**21.3 Database Migration Safety**  
Setiap perubahan database harus:  
* Versioned.  
* Documented.  
* Reversible where practical.  
* Tested.  
* Compatible with existing records.  
* Include constraints.  
* Include RLS.  
* Include indexes.  
Jangan melakukan destructive migration tanpa backup dan persetujuan eksplisit.  
**21.4 Coding Quality**  
Wajib:  
* Reusable components.  
* Modular services.  
* Type safety.  
* Centralized calculations.  
* Validation.  
* Error handling.  
* Logging.  
* Audit trail.  
* Test coverage.  
* Documentation.  
**21.5 No Fake Completion**  
Dilarang menyatakan fitur selesai hanya karena:  
* Halaman sudah muncul.  
* Tombol sudah terlihat.  
* Data dummy muncul.  
* API mengembalikan respons statis.  
* Database table sudah dibuat.  
* Chart sudah dirender.  
Fitur dinyatakan selesai hanya setelah end-to-end functionality terverifikasi.  
  
**PART 22 — REQUIRED DEVELOPMENT OUTPUT**  
Untuk setiap fase, hasilkan:  
**A. Audit Report**  
* Existing feature inventory.  
* Missing feature inventory.  
* Partial implementation.  
* Inactive feature.  
* Failed feature.  
* Dependencies.  
**B. Implementation Report**  
* Files created.  
* Files modified.  
* Files preserved.  
* Database migrations.  
* API routes.  
* Components.  
* Services.  
* Business logic.  
**C. Testing Report**  
* Unit test results.  
* Integration test results.  
* E2E test results.  
* Accounting test results.  
* Security test results.  
* Regression test results.  
**D. Activation Report**  
* Feature enabled.  
* Feature disabled.  
* Feature blocked.  
* Feature verified.  
* Feature requiring manual configuration.  
**E. Phase Gate Report**  
* Required features.  
* Passed criteria.  
* Failed criteria.  
* Blockers.  
* Outstanding issues.  
* Approval recommendation.  
**F. Next Phase Readiness**  
Nyatakan apakah fase berikutnya:  
* READY.  
* READY WITH NON-CRITICAL ISSUES.  
* BLOCKED.  
Jelaskan dependency yang belum selesai.  
  
**PART 23 — FINAL ACCEPTANCE CRITERIA**  
Produk dinyatakan selesai apabila:  
**Functional**  
* Multi-company active.  
* Asset Register active.  
* Acquisition active.  
* Capitalization active.  
* CIP active.  
* Component Accounting active.  
* Depreciation active.  
* Asset Transfer active.  
* Maintenance active.  
* Physical Verification active.  
* Impairment active.  
* Revaluation active.  
* Disposal active.  
* Lease Contract active.  
* Lease Assessment active.  
* ROU active.  
* Lease Liability active.  
* Lease Modification active.  
* CAPEX active.  
* Reporting active.  
* AI active.  
**Accounting**  
* PSAK book verified.  
* IFRS book verified.  
* Fiscal book verified.  
* Depreciation calculations verified.  
* Lease calculations verified.  
* Journal posting balanced.  
* Reconciliation passed.  
* No duplicate posting.  
* Accounting period control works.  
**Security**  
* Authentication verified.  
* RBAC verified.  
* RLS verified.  
* Company isolation verified.  
* Audit trail active.  
* Secret management secure.  
* Maker-checker active.  
**Technical**  
* Production build successful.  
* Database migration successful.  
* API validation successful.  
* No critical runtime errors.  
* No critical regression.  
* Performance acceptable.  
* Backup strategy documented.  
* Vercel deployment successful.  
* Supabase production connection verified.  
**Governance**  
* PRD documented.  
* ERD documented.  
* API documentation available.  
* Accounting rules documented.  
* Testing report available.  
* User manual available.  
* Admin manual available.  
* Phase registry completed.  
  
**PART 24 — INITIAL EXECUTION COMMAND**  
Mulai sekarang dengan menjalankan:  
**PHASE 0 — PROJECT DISCOVERY & REQUIREMENTS VALIDATION**  
Jangan langsung membangun seluruh sistem sekaligus.  
Lakukan pekerjaan berikut:  
1. Validasi seluruh kebutuhan produk dalam dokumen ini.  
2. Susun requirements traceability matrix.  
3. Identifikasi dependency antarmodul.  
4. Tentukan business rules yang memerlukan keputusan akuntansi.  
5. Susun database logical architecture.  
6. Susun detailed ERD.  
7. Susun technical architecture.  
8. Susun feature registry.  
9. Susun 12-phase implementation backlog.  
10. Susun acceptance criteria setiap phase.  
Setelah Phase 0 disetujui, lanjutkan ke Phase 1.  
Pada setiap phase, audit dahulu apa yang sudah tersedia, kemudian implementasikan yang belum tersedia, aktifkan yang belum aktif, dan uji semua fitur yang sudah dibuat.  
Jangan melanjutkan ke fase berikutnya jika critical acceptance criteria belum terpenuhi.  
Jika ada informasi yang belum tersedia, tandai sebagai OPEN REQUIREMENT dan jelaskan asumsi yang diperlukan. Jangan mengarang keputusan bisnis atau accounting policy.  
  
**FINAL PRODUCT VISION**  
Bangun Enterprise Fixed Asset & Lease Accounting Management System yang mampu menjadi pusat pengelolaan aset dan kontrak sewa perusahaan secara menyeluruh.  
Sistem harus memberikan jawaban atas empat pertanyaan manajemen:  
**1. WHAT DO WE OWN?**  
Berapa aset yang dimiliki, di mana lokasinya, siapa penanggung jawabnya, dan bagaimana kondisinya?  
**2. WHAT IS THE FINANCIAL VALUE?**  
Berapa acquisition cost, accumulated depreciation, net book value, ROU asset, dan lease liability?  
**3. HOW EFFICIENTLY DO WE USE OUR ASSETS?**  
Bagaimana utilisasi, maintenance cost, downtime, dan total lifecycle cost?  
**4. WHAT SHOULD MANAGEMENT DO NEXT?**  
Aset mana yang harus dipertahankan, diperbaiki, diganti, dijual, atau menjadi prioritas investasi?  
**FINAL PRINCIPLE:**  
Build a complete, secure, auditable, financially accurate, multi-company Enterprise Fixed Asset & Lease Accounting platform.  
Prioritize accounting correctness, database integrity, traceability, security, and verified functionality over superficial UI completion.  
Every development phase must be auditable, measurable, testable, and independently verifiable.  
**END OF MASTER BLUEPRINT & CODING PROMPT.**  
