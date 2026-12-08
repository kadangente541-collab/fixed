import React, { useMemo, useState } from 'react';
import { useAuth } from './AuthGate.tsx';
import { formatIDR } from '../lib/format.ts';
import {
  Boxes,
  Building2,
  CalendarPlus,
  CheckCircle2,
  FilePlus2,
  FileSignature,
  FolderPlus,
  Landmark,
  Layers,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';

type InputTab = 'ASSET_INPUT' | 'ACQ_CIP_INPUT' | 'LEASE_INPUT' | 'CAPEX_FISCAL_INPUT' | 'ORG_SETUP';

interface BatchAssetRow {
  id: string;
  assetName: string;
  categoryId: string;
  acquisitionCost: string;
  residualValue: string;
  usefulLifeMonths: string;
  depreciationMethod:
    | 'STRAIGHT_LINE'
    | 'DECLINING_BALANCE'
    | 'DOUBLE_DECLINING'
    | 'UNITS_OF_PRODUCTION'
    | 'COMPONENT_BASED';
  acquisitionDate: string;
  department: string;
  location: string;
  custodian: string;
}

export function DataInputCenterView({
  bootstrap,
  selectedCompanyId,
  assets,
  acquisitions,
  cipProjects,
  leases,
  capex,
  onRefresh,
  onNavigate,
}: {
  bootstrap: any;
  selectedCompanyId: string;
  assets: any[];
  acquisitions: any[];
  cipProjects: any[];
  leases: any[];
  capex: any[];
  onRefresh: () => Promise<void>;
  onNavigate: (tab: string) => void;
}) {
  const { apiFetch } = useAuth();
  const [activeTab, setActiveTab] = useState<InputTab>('ASSET_INPUT');
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const companiesList: any[] = bootstrap?.companies || [];
  const currentCompany =
    companiesList.find((c) => c.id === selectedCompanyId) || companiesList[0] || null;
  const organization = (bootstrap?.organizations || [])[0] || null;
  const companyCategories: any[] = useMemo(() => {
    const all = bootstrap?.categories || [];
    const scoped = all.filter((c: any) => c.companyId === selectedCompanyId);
    return scoped.length > 0 ? scoped : all;
  }, [bootstrap?.categories, selectedCompanyId]);
  const companyDepartments: any[] = useMemo(() => {
    const all = bootstrap?.departments || [];
    return all.filter((d: any) => d.companyId === selectedCompanyId);
  }, [bootstrap?.departments, selectedCompanyId]);

  const thresholdIdr = Number(currentCompany?.capitalizationThreshold || 5_000_000);
  const defaultCat = companyCategories[0] || null;
  const defaultDept = companyDepartments[0] || null;

  // --- 1. SINGLE ASSET STATE ---
  const [assetForm, setAssetForm] = useState({
    categoryId: '',
    assetName: '',
    description: '',
    branch: 'HQ',
    department: '',
    costCenter: 'CC-100',
    location: 'Main Facility',
    custodian: '',
    acquisitionDate: '2026-12-01',
    availableForUseDate: '2026-12-01',
    acquisitionCost: '',
    residualValue: '0',
    usefulLifeMonths: '60',
    ifrsUsefulLifeMonths: '',
    depreciationMethod: 'STRAIGHT_LINE' as BatchAssetRow['depreciationMethod'],
    poNumber: '',
    invoiceNumber: '',
    vendorName: '',
  });

  // --- 2. BATCH ASSET GRID & CSV STATE ---
  const [batchRows, setBatchRows] = useState<BatchAssetRow[]>([
    {
      id: 'row-1',
      assetName: '',
      categoryId: '',
      acquisitionCost: '',
      residualValue: '0',
      usefulLifeMonths: '60',
      depreciationMethod: 'STRAIGHT_LINE',
      acquisitionDate: '2026-12-01',
      department: 'Operations',
      location: 'Main Facility',
      custodian: '',
    },
  ]);
  const [csvText, setCsvText] = useState('');

  // --- 3. ACQUISITION, CIP & COMPONENT STATE ---
  const [acqForm, setAcqForm] = useState({
    assetName: '',
    categoryId: '',
    poNumber: '',
    grNumber: '',
    invoiceNumber: '',
    vendorName: '',
    purchasePrice: '',
    freightCost: '0',
    installationCost: '0',
    professionalFees: '0',
    testingCosts: '0',
    sitePrepCosts: '0',
  });
  const [cipForm, setCipForm] = useState({
    projectName: '',
    targetAssetCategoryId: '',
    budgetAmount: '',
    materialCost: '0',
    laborCost: '0',
    contractorCost: '0',
    overheadCost: '0',
    progressPct: '25',
  });
  const [compForm, setCompForm] = useState({
    assetId: '',
    componentName: '',
    cost: '',
    usefulLifeMonths: '36',
    depreciationMethod: 'STRAIGHT_LINE',
  });

  // --- 4. LEASE PSAK 116 STATE ---
  const [leaseForm, setLeaseForm] = useState({
    contractTitle: '',
    lessorName: '',
    assetDescription: '',
    commencementDate: '2026-12-01',
    endDate: '2029-11-30',
    leaseTermMonths: '36',
    paymentAmount: '',
    paymentFrequency: 'MONTHLY' as 'MONTHLY' | 'QUARTERLY' | 'ANNUAL',
    paymentTiming: 'END' as 'END' | 'BEGINNING',
    discountRateAnnual: '8.5',
    initialDirectCosts: '0',
    prepaidLease: '0',
    leaseIncentives: '0',
    restorationObligation: '0',
    hasIdentifiedAsset: true,
    hasEconomicBenefit: true,
    hasRightToDirect: true,
    supplierSubstitutionRight: false,
    renewalOptionNotes: '',
  });

  // --- 5. CAPEX & FISCAL POLICY STATE ---
  const [capexForm, setCapexForm] = useState({
    fiscalYear: '2026',
    department: 'Operations',
    categoryName: 'Mesin & Peralatan',
    budgetAmount: '',
  });
  const [fiscalForm, setFiscalForm] = useState({
    fiscalGroup: 'GOL_1',
    groupName: '',
    usefulLifeYears: '4',
    straightLineRatePct: '25',
    decliningRatePct: '50',
    effectiveDate: '2026-01-01',
    regulationRef: 'UU HPP / PMK-72/2023',
    version: '2026.2',
  });

  // --- 6. ORG & COMPANY SETUP STATE ---
  const [companyEdit, setCompanyEdit] = useState({
    code: '',
    name: '',
    legalName: '',
    taxId: '',
    functionalCurrency: 'IDR',
    capitalizationThreshold: '',
  });
  const [newSubForm, setNewSubForm] = useState({
    code: '',
    name: '',
    legalName: '',
    taxId: '',
    capitalizationThreshold: '5000000',
  });
  const [newDeptForm, setNewDeptForm] = useState({
    code: '',
    name: '',
    costCenter: '',
    profitCenter: '',
    branchName: '',
    locationName: '',
  });
  const [newCatForm, setNewCatForm] = useState({
    code: '',
    name: '',
    defaultUsefulLifeMonths: '60',
    defaultMethod: 'STRAIGHT_LINE' as BatchAssetRow['depreciationMethod'],
    defaultResidualPct: '10',
  });
  const [newPeriodForm, setNewPeriodForm] = useState({
    periodCode: '2027-01',
    fiscalYear: '2027',
    periodMonth: '1',
    startDate: '2027-01-01',
    endDate: '2027-01-31',
  });

  const activeCategoryId = assetForm.categoryId || defaultCat?.id || '';
  const activeDeptName = assetForm.department || defaultDept?.name || 'Operations';

  const parsedCostNum = Number(assetForm.acquisitionCost) || 0;
  const parsedSalvageNum = Number(assetForm.residualValue) || 0;
  const parsedLifeNum = Math.max(1, Number(assetForm.usefulLifeMonths) || 60);
  const estimatedMonthlyDepr =
    parsedCostNum > parsedSalvageNum ? (parsedCostNum - parsedSalvageNum) / parsedLifeNum : 0;

  const acqTotalCost =
    (Number(acqForm.purchasePrice) || 0) +
    (Number(acqForm.freightCost) || 0) +
    (Number(acqForm.installationCost) || 0) +
    (Number(acqForm.professionalFees) || 0) +
    (Number(acqForm.testingCosts) || 0) +
    (Number(acqForm.sitePrepCosts) || 0);

  const estimatedLeasePv = useMemo(() => {
    const pmt = Number(leaseForm.paymentAmount) || 0;
    const months = Number(leaseForm.leaseTermMonths) || 0;
    const annualRate = (Number(leaseForm.discountRateAnnual) || 0) / 100;
    if (pmt <= 0 || months <= 0) return 0;
    const periodsPerYear =
      leaseForm.paymentFrequency === 'MONTHLY'
        ? 12
        : leaseForm.paymentFrequency === 'QUARTERLY'
          ? 4
          : 1;
    const totalPeriods = Math.max(1, Math.round((months / 12) * periodsPerYear));
    const r = annualRate / periodsPerYear;
    let pv = 0;
    for (let t = 1; t <= totalPeriods; t += 1) {
      const exp = leaseForm.paymentTiming === 'BEGINNING' ? t - 1 : t;
      pv += pmt / Math.pow(1 + r, exp);
    }
    return Math.round(pv);
  }, [leaseForm]);

  const handleCategoryChange = (catId: string) => {
    const found = companyCategories.find((c: any) => c.id === catId);
    setAssetForm((prev) => ({
      ...prev,
      categoryId: catId,
      usefulLifeMonths: found ? String(found.defaultUsefulLifeMonths) : prev.usefulLifeMonths,
      depreciationMethod: found ? found.defaultMethod : prev.depreciationMethod,
    }));
  };

  const handleSubmitSingleAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId || !activeCategoryId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const created = await apiFetch('/api/assets', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          categoryId: activeCategoryId,
          assetName: assetForm.assetName,
          description: assetForm.description,
          branch: assetForm.branch || 'HQ',
          department: activeDeptName,
          costCenter: assetForm.costCenter || 'CC-100',
          location: assetForm.location || 'Main Facility',
          custodian: assetForm.custodian || 'Asset Custodian',
          acquisitionDate: assetForm.acquisitionDate,
          availableForUseDate: assetForm.availableForUseDate || assetForm.acquisitionDate,
          acquisitionCost: Number(assetForm.acquisitionCost),
          residualValue: Number(assetForm.residualValue) || 0,
          usefulLifeMonths: Number(assetForm.usefulLifeMonths),
          ...(assetForm.ifrsUsefulLifeMonths
            ? { ifrsUsefulLifeMonths: Number(assetForm.ifrsUsefulLifeMonths) }
            : {}),
          depreciationMethod: assetForm.depreciationMethod,
          poNumber: assetForm.poNumber || undefined,
          invoiceNumber: assetForm.invoiceNumber || undefined,
          vendorName: assetForm.vendorName || undefined,
        }),
      });
      await onRefresh();
      setAssetForm((prev) => ({
        ...prev,
        assetName: '',
        description: '',
        acquisitionCost: '',
        poNumber: '',
        invoiceNumber: '',
        vendorName: '',
      }));
      setFeedback({
        type: 'ok',
        text: `Aset ${created.assetCode} (${created.assetName}) berhasil disimpan ke PostgreSQL beserta 3 buku akuntansi & jurnal kapitalisasi.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal menyimpan aset.' });
    } finally {
      setBusy(false);
    }
  };

  const handleParseCsv = () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const catByCode = new Map<string, string>();
    for (const c of companyCategories) {
      catByCode.set(String(c.code).toUpperCase(), c.id);
    }

    const parsed: BatchAssetRow[] = [];
    for (let i = 0; i < lines.length; i += 1) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (i === 0 && cols[0].toLowerCase().includes('asset')) continue;
      if (!cols[0]) continue;
      const catId = catByCode.get((cols[1] || '').toUpperCase()) || defaultCat?.id || '';
      const methodRaw = (cols[4] || 'STRAIGHT_LINE').toUpperCase();
      const validMethod = [
        'STRAIGHT_LINE',
        'DECLINING_BALANCE',
        'DOUBLE_DECLINING',
        'UNITS_OF_PRODUCTION',
        'COMPONENT_BASED',
      ].includes(methodRaw)
        ? (methodRaw as BatchAssetRow['depreciationMethod'])
        : 'STRAIGHT_LINE';

      parsed.push({
        id: `csv-${Date.now()}-${i}`,
        assetName: cols[0],
        categoryId: catId,
        acquisitionCost: cols[2] || '0',
        residualValue: '0',
        usefulLifeMonths: cols[3] || '60',
        depreciationMethod: validMethod,
        acquisitionDate: cols[5] || '2026-12-01',
        department: cols[6] || 'Operations',
        location: cols[7] || 'Main Facility',
        custodian: cols[8] || 'Asset Custodian',
      });
    }

    if (parsed.length > 0) {
      setBatchRows(parsed);
      setFeedback({
        type: 'ok',
        text: `${parsed.length} baris CSV berhasil diparsing ke tabel pratinjau. Periksa lalu klik Simpan Semua Aset.`,
      });
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleSubmitBatchAssets = async () => {
    const validRows = batchRows.filter(
      (r) => r.assetName.trim().length >= 2 && Number(r.acquisitionCost) > 0
    );
    if (validRows.length === 0) {
      setFeedback({ type: 'err', text: 'Minimal harus ada 1 baris aset dengan nama dan harga perolehan valid.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch('/api/assets/batch', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          items: validRows.map((r) => ({
            categoryId: r.categoryId || defaultCat?.id,
            assetName: r.assetName.trim(),
            department: r.department || 'Operations',
            location: r.location || 'Main Facility',
            custodian: r.custodian || 'Asset Custodian',
            acquisitionDate: r.acquisitionDate || '2026-12-01',
            acquisitionCost: Number(r.acquisitionCost),
            residualValue: Number(r.residualValue) || 0,
            usefulLifeMonths: Math.max(1, Number(r.usefulLifeMonths) || 60),
            depreciationMethod: r.depreciationMethod,
          })),
        }),
      });
      await onRefresh();
      setBatchRows([
        {
          id: `row-${Date.now()}`,
          assetName: '',
          categoryId: defaultCat?.id || '',
          acquisitionCost: '',
          residualValue: '0',
          usefulLifeMonths: '60',
          depreciationMethod: 'STRAIGHT_LINE',
          acquisitionDate: '2026-12-01',
          department: 'Operations',
          location: 'Main Facility',
          custodian: '',
        },
      ]);
      setCsvText('');
      setFeedback({
        type: 'ok',
        text: `${res.count} aset berhasil diimpor sekaligus ke Register Aset Tetap & GL Ledger.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal impor massal aset.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAcquisition = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const created = await apiFetch('/api/acquisitions', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          assetName: acqForm.assetName,
          categoryId: acqForm.categoryId || defaultCat?.id,
          poNumber: acqForm.poNumber,
          grNumber: acqForm.grNumber || undefined,
          invoiceNumber: acqForm.invoiceNumber,
          vendorName: acqForm.vendorName,
          purchasePrice: Number(acqForm.purchasePrice),
          freightCost: Number(acqForm.freightCost) || 0,
          installationCost: Number(acqForm.installationCost) || 0,
          professionalFees: Number(acqForm.professionalFees) || 0,
          testingCosts: Number(acqForm.testingCosts) || 0,
          sitePrepCosts: Number(acqForm.sitePrepCosts) || 0,
        }),
      });
      await onRefresh();
      setAcqForm((prev) => ({
        ...prev,
        assetName: '',
        poNumber: '',
        grNumber: '',
        invoiceNumber: '',
        vendorName: '',
        purchasePrice: '',
      }));
      setFeedback({
        type: 'ok',
        text: `Akuisisi ${created.requestNumber} tersimpan (Status: ${created.assessmentResult}). Siap dikapitalisasi di menu Acquisition & CIP.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal menyimpan akuisisi.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCip = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const created = await apiFetch('/api/cip', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          projectName: cipForm.projectName,
          targetAssetCategoryId: cipForm.targetAssetCategoryId || defaultCat?.id,
          budgetAmount: Number(cipForm.budgetAmount),
          materialCost: Number(cipForm.materialCost) || 0,
          laborCost: Number(cipForm.laborCost) || 0,
          contractorCost: Number(cipForm.contractorCost) || 0,
          overheadCost: Number(cipForm.overheadCost) || 0,
          progressPct: Number(cipForm.progressPct) || 0,
        }),
      });
      await onRefresh();
      setCipForm((prev) => ({ ...prev, projectName: '', budgetAmount: '' }));
      setFeedback({
        type: 'ok',
        text: `Proyek CIP ${created.projectCode} (${created.projectName}) tersimpan.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal menyimpan proyek CIP.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetAssetId = compForm.assetId || assets[0]?.id;
    if (!targetAssetId) {
      setFeedback({ type: 'err', text: 'Belum ada aset induk untuk ditambahkan komponen.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/assets/${targetAssetId}/components`, {
        method: 'POST',
        body: JSON.stringify({
          componentName: compForm.componentName,
          cost: Number(compForm.cost),
          usefulLifeMonths: Number(compForm.usefulLifeMonths),
          depreciationMethod: compForm.depreciationMethod,
        }),
      });
      await onRefresh();
      setCompForm((prev) => ({ ...prev, componentName: '', cost: '' }));
      setFeedback({ type: 'ok', text: 'Komponen aset berhasil ditambahkan.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal menambah komponen.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitLease = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const created = await apiFetch('/api/leases', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          contractTitle: leaseForm.contractTitle,
          lessorName: leaseForm.lessorName,
          assetDescription: leaseForm.assetDescription,
          commencementDate: leaseForm.commencementDate,
          endDate: leaseForm.endDate,
          leaseTermMonths: Number(leaseForm.leaseTermMonths),
          paymentAmount: Number(leaseForm.paymentAmount),
          paymentFrequency: leaseForm.paymentFrequency,
          paymentTiming: leaseForm.paymentTiming,
          discountRateAnnual: Number(leaseForm.discountRateAnnual),
          initialDirectCosts: Number(leaseForm.initialDirectCosts) || 0,
          prepaidLease: Number(leaseForm.prepaidLease) || 0,
          leaseIncentives: Number(leaseForm.leaseIncentives) || 0,
          restorationObligation: Number(leaseForm.restorationObligation) || 0,
          hasIdentifiedAsset: leaseForm.hasIdentifiedAsset,
          hasEconomicBenefit: leaseForm.hasEconomicBenefit,
          hasRightToDirect: leaseForm.hasRightToDirect,
          supplierSubstitutionRight: leaseForm.supplierSubstitutionRight,
          renewalOptionNotes: leaseForm.renewalOptionNotes || undefined,
        }),
      });
      await onRefresh();
      setLeaseForm((prev) => ({
        ...prev,
        contractTitle: '',
        lessorName: '',
        assetDescription: '',
        paymentAmount: '',
      }));
      setFeedback({
        type: 'ok',
        text: `Kontrak Sewa ${created.contractNumber} berhasil dihitung (ROU: ${formatIDR(Number(created.initialRouAsset))}) dan dijadwalkan.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal menyimpan kontrak sewa.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCapex = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/capex', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          fiscalYear: Number(capexForm.fiscalYear),
          department: capexForm.department,
          categoryName: capexForm.categoryName,
          budgetAmount: Number(capexForm.budgetAmount),
        }),
      });
      await onRefresh();
      setCapexForm((prev) => ({ ...prev, budgetAmount: '' }));
      setFeedback({ type: 'ok', text: 'Anggaran CAPEX berhasil ditambahkan.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal menyimpan anggaran CAPEX.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitFiscalPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/fiscal/policies', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          fiscalGroup: fiscalForm.fiscalGroup,
          groupName: fiscalForm.groupName,
          usefulLifeYears: Number(fiscalForm.usefulLifeYears),
          straightLineRatePct: Number(fiscalForm.straightLineRatePct),
          decliningRatePct: Number(fiscalForm.decliningRatePct),
          effectiveDate: fiscalForm.effectiveDate,
          regulationRef: fiscalForm.regulationRef,
          version: fiscalForm.version,
        }),
      });
      setFiscalForm((prev) => ({ ...prev, groupName: '' }));
      setFeedback({ type: 'ok', text: `Kebijakan fiskal ${fiscalForm.fiscalGroup} v${fiscalForm.version} tersimpan.` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal menyimpan kebijakan fiskal.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCompany) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/organizations/companies/${currentCompany.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(companyEdit.code.trim() ? { code: companyEdit.code.trim() } : {}),
          ...(companyEdit.name.trim() ? { name: companyEdit.name.trim(), legalName: companyEdit.legalName.trim() || companyEdit.name.trim() } : {}),
          ...(companyEdit.taxId.trim() ? { taxId: companyEdit.taxId.trim() } : {}),
          functionalCurrency: companyEdit.functionalCurrency,
          ...(companyEdit.capitalizationThreshold
            ? { capitalizationThreshold: Number(companyEdit.capitalizationThreshold) }
            : {}),
        }),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Profil perusahaan aktif berhasil diperbarui.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal memperbarui perusahaan.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSubsidiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/organizations/companies', {
        method: 'POST',
        body: JSON.stringify({
          organizationId: organization.id,
          parentCompanyId: currentCompany?.id,
          code: newSubForm.code,
          name: newSubForm.name,
          legalName: newSubForm.legalName || newSubForm.name,
          taxId: newSubForm.taxId || '00.000.000.0-000.000',
          capitalizationThreshold: Number(newSubForm.capitalizationThreshold) || 5_000_000,
        }),
      });
      await onRefresh();
      setNewSubForm({ code: '', name: '', legalName: '', taxId: '', capitalizationThreshold: '5000000' });
      setFeedback({ type: 'ok', text: 'Entitas perusahaan baru berhasil didaftarkan.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal mendaftarkan entitas baru.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/organizations/departments', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          ...newDeptForm,
        }),
      });
      await onRefresh();
      setNewDeptForm({ code: '', name: '', costCenter: '', profitCenter: '', branchName: '', locationName: '' });
      setFeedback({ type: 'ok', text: 'Departemen & Cost Center berhasil ditambahkan.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal menambah departemen.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/organizations/categories', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          code: newCatForm.code,
          name: newCatForm.name,
          defaultUsefulLifeMonths: Number(newCatForm.defaultUsefulLifeMonths),
          defaultMethod: newCatForm.defaultMethod,
          defaultResidualPct: Number(newCatForm.defaultResidualPct) || 0,
        }),
      });
      await onRefresh();
      setNewCatForm({
        code: '',
        name: '',
        defaultUsefulLifeMonths: '60',
        defaultMethod: 'STRAIGHT_LINE',
        defaultResidualPct: '10',
      });
      setFeedback({ type: 'ok', text: 'Kategori aset baru berhasil disimpan.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal menambah kategori aset.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/periods', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId,
          periodCode: newPeriodForm.periodCode,
          fiscalYear: Number(newPeriodForm.fiscalYear),
          periodMonth: Number(newPeriodForm.periodMonth),
          startDate: newPeriodForm.startDate,
          endDate: newPeriodForm.endDate,
        }),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: `Periode akuntansi ${newPeriodForm.periodCode} berhasil dibuat.` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal membuat periode akuntansi.' });
    } finally {
      setBusy(false);
    }
  };

  const handleResetBlankWorkspace = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/workspace/reset-blank', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setConfirmReset(false);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: 'Seluruh data template/simulasi telah dibersihkan. Workspace kembali kosong siap untuk input data baru.',
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal mereset workspace.' });
    } finally {
      setBusy(false);
    }
  };

  const isEmptyWorkspace =
    assets.length === 0 && acquisitions.length === 0 && cipProjects.length === 0 && leases.length === 0;

  return (
    <div className="space-y-5">
      {/* Header & Live Data Counters */}
      <div className="bg-[#0D1118] border border-[#273342] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <FilePlus2 className="w-5 h-5 text-[#19C7D9]" />
            <h2 className="font-display text-base font-bold text-[#F1F5F9]">
              Modul Input Data Operasional &amp; Master Perusahaan
            </h2>
          </div>
          <p className="text-xs text-[#A5B1C2] mt-1">
            Entri langsung ke PostgreSQL Cloud SQL untuk entitas perusahaan {currentCompany?.name || 'Aktif'} (Threshold Kapitalisasi:{' '}
            <span className="font-mono-num text-[#19C7D9]">{formatIDR(thresholdIdr)}</span>).
          </p>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#718096] font-mono-num mt-2">
            <span>Aset Tetap: <strong className="text-[#F1F5F9]">{assets.length}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Akuisisi: <strong className="text-[#F1F5F9]">{acquisitions.length}</strong></span>
            <span aria-hidden="true">·</span>
            <span>CIP: <strong className="text-[#F1F5F9]">{cipProjects.length}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Kontrak Sewa: <strong className="text-[#F1F5F9]">{leases.length}</strong></span>
            <span aria-hidden="true">·</span>
            <span>CAPEX: <strong className="text-[#F1F5F9]">{capex.length}</strong></span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isEmptyWorkspace && (
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="px-3 py-2 rounded-lg bg-[#182230] hover:bg-[#398BFF] border border-[#273342] text-xs font-medium text-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              Lihat Executive Dashboard
            </button>
          )}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#121923] hover:bg-[#EF4444]/15 border border-[#273342] hover:border-[#EF4444]/40 text-xs text-[#A5B1C2] hover:text-[#EF4444] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Bersihkan Data ke Kosong</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-lg px-3 py-1.5">
              <span className="text-[11px] text-[#EF4444]">Hapus semua data?</span>
              <button
                type="button"
                disabled={busy}
                onClick={handleResetBlankWorkspace}
                className="px-2.5 py-1 rounded bg-[#EF4444] text-white text-[11px] font-medium cursor-pointer"
              >
                Ya, Kosongkan
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded bg-[#121923] text-[#A5B1C2] text-[11px] cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#22C55E]/10 border-[#22C55E]/40 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#EF4444]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="bg-[#0D1118] border border-[#273342] rounded-xl p-1.5 flex flex-wrap gap-1.5">
        {[
          { id: 'ASSET_INPUT' as const, label: '1. Input Aset Tetap & Batch CSV', icon: Boxes },
          { id: 'ACQ_CIP_INPUT' as const, label: '2. Akuisisi, CIP & Komponen', icon: ShoppingBag },
          { id: 'LEASE_INPUT' as const, label: '3. Kontrak Sewa PSAK 116', icon: FileSignature },
          { id: 'CAPEX_FISCAL_INPUT' as const, label: '4. Anggaran CAPEX & Kebijakan Fiskal', icon: Wallet },
          { id: 'ORG_SETUP' as const, label: '5. Setup Perusahaan, Dept & Kategori', icon: Building2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#398BFF] text-white'
                  : 'text-[#A5B1C2] hover:text-[#F1F5F9] hover:bg-[#182230]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: SINGLE ASSET & BATCH CSV IMPORTER */}
      {activeTab === 'ASSET_INPUT' && (
        <div className="space-y-6">
          {/* Single Fixed Asset Entry */}
          <form
            onSubmit={handleSubmitSingleAsset}
            className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#273342] pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                  Input Aset Tetap Baru (Single Entry)
                </h3>
                <p className="text-xs text-[#A5B1C2]">
                  Otomatis membentuk buku PSAK, IFRS, dan Fiskal serta jurnal kapitalisasi seimbang di General Ledger.
                </p>
              </div>
              {parsedCostNum > 0 && (
                <div className="text-right font-mono-num text-xs">
                  <p className={parsedCostNum >= thresholdIdr ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                    {parsedCostNum >= thresholdIdr
                      ? 'Memenuhi Threshold Kapitalisasi'
                      : `Di bawah threshold (${formatIDR(thresholdIdr)})`}
                  </p>
                  <p className="text-[#A5B1C2] text-[11px]">
                    Est. Penyusutan/Bln: {formatIDR(estimatedMonthlyDepr)}
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
              <div>
                <label className="text-[#A5B1C2] block mb-1">Kategori Aset *</label>
                <select
                  value={activeCategoryId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                >
                  {companyCategories.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name} ({c.defaultUsefulLifeMonths} bln)
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="text-[#A5B1C2] block mb-1">Nama Aset Tetap *</label>
                <input
                  required
                  value={assetForm.assetName}
                  onChange={(e) => setAssetForm({ ...assetForm, assetName: e.target.value })}
                  placeholder="Contoh: Mesin CNC Milling 5-Axis / Truk Operasional"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Harga Perolehan (IDR) *</label>
                <input
                  required
                  type="number"
                  min="1"
                  value={assetForm.acquisitionCost}
                  onChange={(e) => setAssetForm({ ...assetForm, acquisitionCost: e.target.value })}
                  placeholder="250000000"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Nilai Residu / Sisa (IDR)</label>
                <input
                  type="number"
                  min="0"
                  value={assetForm.residualValue}
                  onChange={(e) => setAssetForm({ ...assetForm, residualValue: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Umur Manfaat PSAK (Bulan) *</label>
                <input
                  required
                  type="number"
                  min="1"
                  value={assetForm.usefulLifeMonths}
                  onChange={(e) => setAssetForm({ ...assetForm, usefulLifeMonths: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Umur Manfaat IFRS (Opsional)</label>
                <input
                  type="number"
                  min="1"
                  value={assetForm.ifrsUsefulLifeMonths}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, ifrsUsefulLifeMonths: e.target.value })
                  }
                  placeholder="Sama dgn PSAK jika kosong"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Metode Penyusutan *</label>
                <select
                  value={assetForm.depreciationMethod}
                  onChange={(e) =>
                    setAssetForm({
                      ...assetForm,
                      depreciationMethod: e.target.value as BatchAssetRow['depreciationMethod'],
                    })
                  }
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                >
                  <option value="STRAIGHT_LINE">Garis Lurus (Straight Line)</option>
                  <option value="DECLINING_BALANCE">Saldo Menurun (Declining)</option>
                  <option value="DOUBLE_DECLINING">Saldo Menurun Ganda (DDB)</option>
                  <option value="UNITS_OF_PRODUCTION">Unit Produksi (UOP)</option>
                  <option value="COMPONENT_BASED">Berbasis Komponen</option>
                </select>
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Tanggal Perolehan *</label>
                <input
                  required
                  type="date"
                  value={assetForm.acquisitionDate}
                  onChange={(e) =>
                    setAssetForm({
                      ...assetForm,
                      acquisitionDate: e.target.value,
                      availableForUseDate: e.target.value,
                    })
                  }
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Departemen / Cost Center</label>
                <input
                  value={activeDeptName}
                  onChange={(e) => setAssetForm({ ...assetForm, department: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Lokasi / Cabang</label>
                <input
                  value={assetForm.location}
                  onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Penanggung Jawab (Custodian)</label>
                <input
                  value={assetForm.custodian}
                  onChange={(e) => setAssetForm({ ...assetForm, custodian: e.target.value })}
                  placeholder="Nama PIC / Kepala Unit"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Vendor / Pemasok</label>
                <input
                  value={assetForm.vendorName}
                  onChange={(e) => setAssetForm({ ...assetForm, vendorName: e.target.value })}
                  placeholder="Nama supplier"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Nomor PO</label>
                <input
                  value={assetForm.poNumber}
                  onChange={(e) => setAssetForm({ ...assetForm, poNumber: e.target.value })}
                  placeholder="PO-2026-..."
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Nomor Invoice</label>
                <input
                  value={assetForm.invoiceNumber}
                  onChange={(e) => setAssetForm({ ...assetForm, invoiceNumber: e.target.value })}
                  placeholder="INV-..."
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
                />
              </div>

              <div>
                <label className="text-[#A5B1C2] block mb-1">Catatan / Spesifikasi</label>
                <input
                  value={assetForm.description}
                  onChange={(e) => setAssetForm({ ...assetForm, description: e.target.value })}
                  placeholder="Serial number atau spesifikasi"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={busy || !selectedCompanyId}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#398BFF] hover:bg-[#398BFF]/90 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{busy ? 'Menyimpan...' : 'Simpan & Kapitalisasi Aset'}</span>
              </button>
            </div>
          </form>

          {/* Batch Spreadsheet & CSV Import */}
          <div className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#273342] pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                  Input Massal / Impor CSV Aset Tetap (Batch Entry)
                </h3>
                <p className="text-xs text-[#A5B1C2]">
                  Tambahkan banyak baris sekaligus atau tempel/unggah file CSV dengan format:{' '}
                  <span className="font-mono text-[#19C7D9]">
                    NamaAset,KodeKategori,Harga,UmurBulan,Metode,TglPerolehan,Departemen,Lokasi,PIC
                  </span>
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#080B10] hover:bg-[#182230] border border-[#273342] text-xs text-[#F1F5F9] cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#19C7D9]" />
                <span>Pilih File .CSV</span>
                <input type="file" accept=".csv,.txt" onChange={handleCsvFileUpload} className="hidden" />
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <textarea
                rows={3}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Server Rack Dell R750,IT-EQ,185000000,48,DOUBLE_DECLINING,2026-12-05,IT,Data Center,Budi&#10;Forklift Toyota 3T,FLEET,320000000,60,STRAIGHT_LINE,2026-12-05,Warehouse,Gudang A,Rina"
                className="lg:col-span-10 bg-[#080B10] border border-[#273342] rounded-lg p-3 text-xs text-[#F1F5F9] font-mono"
              />
              <button
                type="button"
                onClick={handleParseCsv}
                className="lg:col-span-2 px-3 py-2 rounded-lg bg-[#182230] hover:bg-[#398BFF] border border-[#273342] text-xs font-medium text-white cursor-pointer"
              >
                Parse CSV ke Tabel
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0D1118] text-[#A5B1C2] border-b border-[#273342]">
                  <tr>
                    <th className="py-2 px-2">Nama Aset</th>
                    <th className="py-2 px-2">Kategori</th>
                    <th className="py-2 px-2">Harga (IDR)</th>
                    <th className="py-2 px-2">Umur (Bln)</th>
                    <th className="py-2 px-2">Metode</th>
                    <th className="py-2 px-2">Tgl Perolehan</th>
                    <th className="py-2 px-2">Dept / Lokasi</th>
                    <th className="py-2 px-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#273342]/60">
                  {batchRows.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="py-1.5 px-1.5">
                        <input
                          value={row.assetName}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, assetName: e.target.value } : r))
                            )
                          }
                          placeholder="Nama aset"
                          className="w-full bg-[#080B10] border border-[#273342] rounded px-2 py-1 text-xs text-[#F1F5F9]"
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        <select
                          value={row.categoryId || defaultCat?.id || ''}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, categoryId: e.target.value } : r))
                            )
                          }
                          className="bg-[#080B10] border border-[#273342] rounded px-2 py-1 text-xs text-[#F1F5F9]"
                        >
                          {companyCategories.map((c: any) => (
                            <option key={c.id} value={c.id}>
                              {c.code}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 px-1.5">
                        <input
                          type="number"
                          value={row.acquisitionCost}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, acquisitionCost: e.target.value } : r
                              )
                            )
                          }
                          placeholder="50000000"
                          className="w-32 bg-[#080B10] border border-[#273342] rounded px-2 py-1 text-xs text-[#F1F5F9] font-mono-num"
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        <input
                          type="number"
                          value={row.usefulLifeMonths}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, usefulLifeMonths: e.target.value } : r
                              )
                            )
                          }
                          className="w-16 bg-[#080B10] border border-[#273342] rounded px-2 py-1 text-xs text-[#F1F5F9] font-mono-num"
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        <select
                          value={row.depreciationMethod}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      depreciationMethod: e.target.value as BatchAssetRow['depreciationMethod'],
                                    }
                                  : r
                              )
                            )
                          }
                          className="bg-[#080B10] border border-[#273342] rounded px-2 py-1 text-xs text-[#F1F5F9]"
                        >
                          <option value="STRAIGHT_LINE">STRAIGHT_LINE</option>
                          <option value="DOUBLE_DECLINING">DOUBLE_DECLINING</option>
                          <option value="DECLINING_BALANCE">DECLINING_BALANCE</option>
                          <option value="UNITS_OF_PRODUCTION">UOP</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-1.5">
                        <input
                          type="date"
                          value={row.acquisitionDate}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, acquisitionDate: e.target.value } : r
                              )
                            )
                          }
                          className="bg-[#080B10] border border-[#273342] rounded px-2 py-1 text-xs text-[#F1F5F9] font-mono-num"
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        <input
                          value={row.location}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, location: e.target.value } : r))
                            )
                          }
                          className="w-28 bg-[#080B10] border border-[#273342] rounded px-2 py-1 text-xs text-[#F1F5F9]"
                        />
                      </td>
                      <td className="py-1.5 px-1.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setBatchRows((prev) =>
                              prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                            )
                          }
                          className="p-1 text-[#718096] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  setBatchRows((prev) => [
                    ...prev,
                    {
                      id: `row-${Date.now()}-${prev.length}`,
                      assetName: '',
                      categoryId: defaultCat?.id || '',
                      acquisitionCost: '',
                      residualValue: '0',
                      usefulLifeMonths: '60',
                      depreciationMethod: 'STRAIGHT_LINE',
                      acquisitionDate: '2026-12-01',
                      department: 'Operations',
                      location: 'Main Facility',
                      custodian: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#080B10] hover:bg-[#182230] border border-[#273342] text-xs text-[#F1F5F9] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Baris</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleSubmitBatchAssets}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#22C55E] hover:bg-[#22C55E]/90 text-[#080B10] text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Simpan Semua Baris ke Database</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ACQUISITION, CIP & COMPONENT INPUT */}
      {activeTab === 'ACQ_CIP_INPUT' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Asset Acquisition Form */}
          <form
            onSubmit={handleSubmitAcquisition}
            className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#273342] pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                  Input Akuisisi &amp; Alokasi Biaya (PO / GR / Invoice)
                </h3>
                <p className="text-xs text-[#A5B1C2]">
                  Total Kapitalisasi: <strong className="font-mono-num text-[#19C7D9]">{formatIDR(acqTotalCost)}</strong>
                </p>
              </div>
              <span className="font-mono text-[11px] text-[#22C55E]">
                {acqTotalCost >= thresholdIdr ? 'CAPITALIZE' : 'EXPENSE'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="text-[#A5B1C2] block mb-1">Nama Aset yang Dibeli *</label>
                <input
                  required
                  value={acqForm.assetName}
                  onChange={(e) => setAcqForm({ ...acqForm, assetName: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Kategori *</label>
                <select
                  value={acqForm.categoryId || defaultCat?.id || ''}
                  onChange={(e) => setAcqForm({ ...acqForm, categoryId: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                >
                  {companyCategories.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Vendor / Supplier *</label>
                <input
                  required
                  value={acqForm.vendorName}
                  onChange={(e) => setAcqForm({ ...acqForm, vendorName: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Nomor PO *</label>
                <input
                  required
                  value={acqForm.poNumber}
                  onChange={(e) => setAcqForm({ ...acqForm, poNumber: e.target.value })}
                  placeholder="PO-2026-001"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Nomor Invoice *</label>
                <input
                  required
                  value={acqForm.invoiceNumber}
                  onChange={(e) => setAcqForm({ ...acqForm, invoiceNumber: e.target.value })}
                  placeholder="INV-2026-001"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Harga Beli Pokok (IDR) *</label>
                <input
                  required
                  type="number"
                  min="1"
                  value={acqForm.purchasePrice}
                  onChange={(e) => setAcqForm({ ...acqForm, purchasePrice: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Biaya Pengiriman (Freight)</label>
                <input
                  type="number"
                  min="0"
                  value={acqForm.freightCost}
                  onChange={(e) => setAcqForm({ ...acqForm, freightCost: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Biaya Instalasi</label>
                <input
                  type="number"
                  min="0"
                  value={acqForm.installationCost}
                  onChange={(e) => setAcqForm({ ...acqForm, installationCost: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Pengujian &amp; Site Prep</label>
                <input
                  type="number"
                  min="0"
                  value={acqForm.testingCosts}
                  onChange={(e) => setAcqForm({ ...acqForm, testingCosts: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-[#398BFF] hover:bg-[#398BFF]/90 text-white text-xs font-semibold cursor-pointer"
            >
              Simpan Data Akuisisi
            </button>
          </form>

          {/* CIP & Component Forms */}
          <div className="space-y-5">
            <form
              onSubmit={handleSubmitCip}
              className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3.5"
            >
              <h3 className="font-display text-sm font-bold text-[#F1F5F9] border-b border-[#273342] pb-2">
                Input Proyek Konstruksi Dalam Pengerjaan (CIP)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="text-[#A5B1C2] block mb-1">Nama Proyek CIP *</label>
                  <input
                    required
                    value={cipForm.projectName}
                    onChange={(e) => setCipForm({ ...cipForm, projectName: e.target.value })}
                    placeholder="Contoh: Pembangunan Gudang Line B"
                    className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="text-[#A5B1C2] block mb-1">Kategori Target</label>
                  <select
                    value={cipForm.targetAssetCategoryId || defaultCat?.id || ''}
                    onChange={(e) =>
                      setCipForm({ ...cipForm, targetAssetCategoryId: e.target.value })
                    }
                    className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                  >
                    {companyCategories.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[#A5B1C2] block mb-1">Anggaran Proyek (IDR) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={cipForm.budgetAmount}
                    onChange={(e) => setCipForm({ ...cipForm, budgetAmount: e.target.value })}
                    className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-[#A5B1C2] block mb-1">Biaya Material + Kontraktor</label>
                  <input
                    type="number"
                    min="0"
                    value={cipForm.materialCost}
                    onChange={(e) => setCipForm({ ...cipForm, materialCost: e.target.value })}
                    className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-[#A5B1C2] block mb-1">Progres Penyelesaian (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={cipForm.progressPct}
                    onChange={(e) => setCipForm({ ...cipForm, progressPct: e.target.value })}
                    className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-lg bg-[#182230] hover:bg-[#398BFF] border border-[#273342] text-white text-xs font-semibold cursor-pointer"
              >
                Simpan Proyek CIP
              </button>
            </form>

            <form
              onSubmit={handleSubmitComponent}
              className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3.5"
            >
              <h3 className="font-display text-sm font-bold text-[#F1F5F9] border-b border-[#273342] pb-2">
                Tambah Sub-Komponen Aset (PSAK 16)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="text-[#A5B1C2] block mb-1">Aset Induk</label>
                  <select
                    value={compForm.assetId || assets[0]?.id || ''}
                    onChange={(e) => setCompForm({ ...compForm, assetId: e.target.value })}
                    className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                  >
                    {assets.length === 0 ? (
                      <option value="">Belum ada aset terdaftar</option>
                    ) : (
                      assets.map((a: any) => (
                        <option key={a.id} value={a.id}>
                          {a.assetCode} — {a.assetName}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="text-[#A5B1C2] block mb-1">Nama Komponen *</label>
                  <input
                    required
                    value={compForm.componentName}
                    onChange={(e) => setCompForm({ ...compForm, componentName: e.target.value })}
                    placeholder="Contoh: Motor Penggerak Utama"
                    className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="text-[#A5B1C2] block mb-1">Alokasi Biaya (IDR) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={compForm.cost}
                    onChange={(e) => setCompForm({ ...compForm, cost: e.target.value })}
                    className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy || assets.length === 0}
                className="w-full py-2 rounded-lg bg-[#182230] hover:bg-[#398BFF] disabled:opacity-40 border border-[#273342] text-white text-xs font-semibold cursor-pointer"
              >
                Simpan Komponen Aset
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: PSAK 116 / IFRS 16 LEASE INPUT */}
      {activeTab === 'LEASE_INPUT' && (
        <form
          onSubmit={handleSubmitLease}
          className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#273342] pb-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                Input Kontrak Sewa Baru (PSAK 116 / IFRS 16)
              </h3>
              <p className="text-xs text-[#A5B1C2]">
                Menghitung Nilai Kini (Present Value) Liabilitas Sewa &amp; Aset Hak-Guna (ROU Asset) secara otomatis.
              </p>
            </div>
            <div className="text-right font-mono-num text-xs">
              <p className="text-[#19C7D9]">Est. PV Liabilitas: {formatIDR(estimatedLeasePv)}</p>
              <p className="text-[11px] text-[#718096]">
                {leaseForm.hasIdentifiedAsset &&
                leaseForm.hasEconomicBenefit &&
                leaseForm.hasRightToDirect &&
                !leaseForm.supplierSubstitutionRight
                  ? 'Memenuhi Kriteria CONTAINS_LEASE'
                  : 'Diklasifikasikan SERVICE_CONTRACT'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            <div className="sm:col-span-2">
              <label className="text-[#A5B1C2] block mb-1">Judul Kontrak Sewa *</label>
              <input
                required
                value={leaseForm.contractTitle}
                onChange={(e) => setLeaseForm({ ...leaseForm, contractTitle: e.target.value })}
                placeholder="Contoh: Sewa Gudang Distribusi Jakarta"
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Nama Lessor (Pemberi Sewa) *</label>
              <input
                required
                value={leaseForm.lessorName}
                onChange={(e) => setLeaseForm({ ...leaseForm, lessorName: e.target.value })}
                placeholder="PT Properti..."
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Deskripsi Objek Sewa *</label>
              <input
                required
                value={leaseForm.assetDescription}
                onChange={(e) => setLeaseForm({ ...leaseForm, assetDescription: e.target.value })}
                placeholder="Gudang 2.000 m2 / Armada"
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Tanggal Mulai *</label>
              <input
                required
                type="date"
                value={leaseForm.commencementDate}
                onChange={(e) => setLeaseForm({ ...leaseForm, commencementDate: e.target.value })}
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
              />
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Tanggal Berakhir *</label>
              <input
                required
                type="date"
                value={leaseForm.endDate}
                onChange={(e) => setLeaseForm({ ...leaseForm, endDate: e.target.value })}
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
              />
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Tenor Sewa (Bulan) *</label>
              <input
                required
                type="number"
                min="1"
                value={leaseForm.leaseTermMonths}
                onChange={(e) => setLeaseForm({ ...leaseForm, leaseTermMonths: e.target.value })}
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
              />
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Nominal Cicilan per Periode (IDR) *</label>
              <input
                required
                type="number"
                min="1"
                value={leaseForm.paymentAmount}
                onChange={(e) => setLeaseForm({ ...leaseForm, paymentAmount: e.target.value })}
                placeholder="45000000"
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
              />
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Frekuensi Pembayaran</label>
              <select
                value={leaseForm.paymentFrequency}
                onChange={(e) =>
                  setLeaseForm({ ...leaseForm, paymentFrequency: e.target.value as any })
                }
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
              >
                <option value="MONTHLY">Bulanan (Monthly)</option>
                <option value="QUARTERLY">Triwulanan (Quarterly)</option>
                <option value="ANNUAL">Tahunan (Annual)</option>
              </select>
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Waktu Pembayaran</label>
              <select
                value={leaseForm.paymentTiming}
                onChange={(e) =>
                  setLeaseForm({ ...leaseForm, paymentTiming: e.target.value as any })
                }
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
              >
                <option value="END">Akhir Periode (In Arrears)</option>
                <option value="BEGINNING">Awal Periode (In Advance)</option>
              </select>
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Suku Bunga Diskonto / IBR (% p.a.)</label>
              <input
                required
                type="number"
                step="0.01"
                value={leaseForm.discountRateAnnual}
                onChange={(e) => setLeaseForm({ ...leaseForm, discountRateAnnual: e.target.value })}
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
              />
            </div>
            <div>
              <label className="text-[#A5B1C2] block mb-1">Biaya Langsung Awal (IDC)</label>
              <input
                type="number"
                min="0"
                value={leaseForm.initialDirectCosts}
                onChange={(e) => setLeaseForm({ ...leaseForm, initialDirectCosts: e.target.value })}
                className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 text-xs">
            <label className="flex items-center gap-2 bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={leaseForm.hasIdentifiedAsset}
                onChange={(e) =>
                  setLeaseForm({ ...leaseForm, hasIdentifiedAsset: e.target.checked })
                }
              />
              <span className="text-[#F1F5F9]">Aset Teridentifikasi</span>
            </label>
            <label className="flex items-center gap-2 bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={leaseForm.hasEconomicBenefit}
                onChange={(e) =>
                  setLeaseForm({ ...leaseForm, hasEconomicBenefit: e.target.checked })
                }
              />
              <span className="text-[#F1F5F9]">Manfaat Ekonomi Substansial</span>
            </label>
            <label className="flex items-center gap-2 bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={leaseForm.hasRightToDirect}
                onChange={(e) =>
                  setLeaseForm({ ...leaseForm, hasRightToDirect: e.target.checked })
                }
              />
              <span className="text-[#F1F5F9]">Hak Mengarahkan Penggunaan</span>
            </label>
            <label className="flex items-center gap-2 bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={leaseForm.supplierSubstitutionRight}
                onChange={(e) =>
                  setLeaseForm({ ...leaseForm, supplierSubstitutionRight: e.target.checked })
                }
              />
              <span className="text-[#F1F5F9]">Hak Substitusi Pemasok</span>
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-lg bg-[#398BFF] hover:bg-[#398BFF]/90 text-white text-xs font-semibold cursor-pointer"
            >
              Simpan &amp; Hitung Jadwal Sewa
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: CAPEX BUDGET & FISCAL TAX POLICY INPUT */}
      {activeTab === 'CAPEX_FISCAL_INPUT' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form
            onSubmit={handleSubmitCapex}
            className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-[#273342] pb-3">
              <Wallet className="w-4 h-4 text-[#19C7D9]" />
              <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                Input Anggaran CAPEX Departemen
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[#A5B1C2] block mb-1">Tahun Fiskal *</label>
                <input
                  required
                  type="number"
                  value={capexForm.fiscalYear}
                  onChange={(e) => setCapexForm({ ...capexForm, fiscalYear: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Departemen *</label>
                <input
                  required
                  value={capexForm.department}
                  onChange={(e) => setCapexForm({ ...capexForm, department: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Kategori Belanja Modal *</label>
                <input
                  required
                  value={capexForm.categoryName}
                  onChange={(e) => setCapexForm({ ...capexForm, categoryName: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Nilai Anggaran (IDR) *</label>
                <input
                  required
                  type="number"
                  min="1"
                  value={capexForm.budgetAmount}
                  onChange={(e) => setCapexForm({ ...capexForm, budgetAmount: e.target.value })}
                  placeholder="1000000000"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-[#398BFF] hover:bg-[#398BFF]/90 text-white text-xs font-semibold cursor-pointer"
            >
              Simpan Anggaran CAPEX
            </button>
          </form>

          <form
            onSubmit={handleSubmitFiscalPolicy}
            className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-[#273342] pb-3">
              <Landmark className="w-4 h-4 text-[#19C7D9]" />
              <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                Input Kebijakan Penyusutan Fiskal (PMK-72/2023)
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[#A5B1C2] block mb-1">Kelompok Fiskal</label>
                <input
                  required
                  value={fiscalForm.fiscalGroup}
                  onChange={(e) => setFiscalForm({ ...fiscalForm, fiscalGroup: e.target.value })}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Deskripsi Kelompok *</label>
                <input
                  required
                  value={fiscalForm.groupName}
                  onChange={(e) => setFiscalForm({ ...fiscalForm, groupName: e.target.value })}
                  placeholder="Contoh: Golongan 1 — Mesin Ringan"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Masa Manfaat (Tahun)</label>
                <input
                  type="number"
                  value={fiscalForm.usefulLifeYears}
                  onChange={(e) =>
                    setFiscalForm({ ...fiscalForm, usefulLifeYears: e.target.value })
                  }
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Tarif Garis Lurus / Saldo Menurun (%)</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={fiscalForm.straightLineRatePct}
                    onChange={(e) =>
                      setFiscalForm({ ...fiscalForm, straightLineRatePct: e.target.value })
                    }
                    className="w-1/2 bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                  />
                  <input
                    type="number"
                    value={fiscalForm.decliningRatePct}
                    onChange={(e) =>
                      setFiscalForm({ ...fiscalForm, decliningRatePct: e.target.value })
                    }
                    className="w-1/2 bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-[#182230] hover:bg-[#398BFF] border border-[#273342] text-white text-xs font-semibold cursor-pointer"
            >
              Simpan Versi Kebijakan Fiskal
            </button>
          </form>
        </div>
      )}

      {/* TAB 5: COMPANY, DEPARTMENT, CATEGORY & PERIOD SETUP */}
      {activeTab === 'ORG_SETUP' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Edit Active Company */}
          <form
            onSubmit={handleUpdateCompany}
            className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2 border-b border-[#273342] pb-2">
              <Building2 className="w-4 h-4 text-[#19C7D9]" />
              <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                Sesuaikan Identitas Perusahaan Aktif ({currentCompany?.code})
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[#A5B1C2] block mb-1">Kode Perusahaan</label>
                <input
                  value={companyEdit.code}
                  onChange={(e) => setCompanyEdit({ ...companyEdit, code: e.target.value })}
                  placeholder={currentCompany?.code || 'ENT-01'}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Nama Perusahaan</label>
                <input
                  value={companyEdit.name}
                  onChange={(e) => setCompanyEdit({ ...companyEdit, name: e.target.value })}
                  placeholder={currentCompany?.name || 'PT ...'}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">NPWP / Tax ID</label>
                <input
                  value={companyEdit.taxId}
                  onChange={(e) => setCompanyEdit({ ...companyEdit, taxId: e.target.value })}
                  placeholder={currentCompany?.taxId}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Threshold Kapitalisasi (IDR)</label>
                <input
                  type="number"
                  value={companyEdit.capitalizationThreshold}
                  onChange={(e) =>
                    setCompanyEdit({ ...companyEdit, capitalizationThreshold: e.target.value })
                  }
                  placeholder={String(thresholdIdr)}
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-[#398BFF] hover:bg-[#398BFF]/90 text-white text-xs font-semibold cursor-pointer"
            >
              Simpan Profil Perusahaan
            </button>
          </form>

          {/* Add Subsidiary Company */}
          <form
            onSubmit={handleCreateSubsidiary}
            className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2 border-b border-[#273342] pb-2">
              <Layers className="w-4 h-4 text-[#19C7D9]" />
              <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                Tambah Entitas Anak Perusahaan Baru
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[#A5B1C2] block mb-1">Kode Entitas *</label>
                <input
                  required
                  value={newSubForm.code}
                  onChange={(e) => setNewSubForm({ ...newSubForm, code: e.target.value })}
                  placeholder="SUB-02"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Nama Entitas *</label>
                <input
                  required
                  value={newSubForm.name}
                  onChange={(e) => setNewSubForm({ ...newSubForm, name: e.target.value })}
                  placeholder="PT Anak Usaha"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">NPWP</label>
                <input
                  value={newSubForm.taxId}
                  onChange={(e) => setNewSubForm({ ...newSubForm, taxId: e.target.value })}
                  placeholder="01.000.000.0-000.000"
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
                />
              </div>
              <div>
                <label className="text-[#A5B1C2] block mb-1">Threshold Kapitalisasi</label>
                <input
                  type="number"
                  value={newSubForm.capitalizationThreshold}
                  onChange={(e) =>
                    setNewSubForm({ ...newSubForm, capitalizationThreshold: e.target.value })
                  }
                  className="w-full bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-[#182230] hover:bg-[#398BFF] border border-[#273342] text-white text-xs font-semibold cursor-pointer"
            >
              Daftarkan Anak Perusahaan
            </button>
          </form>

          {/* Add Department & Asset Category */}
          <form
            onSubmit={handleCreateDept}
            className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2 border-b border-[#273342] pb-2">
              <FolderPlus className="w-4 h-4 text-[#19C7D9]" />
              <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                Tambah Departemen &amp; Cost Center
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                value={newDeptForm.code}
                onChange={(e) => setNewDeptForm({ ...newDeptForm, code: e.target.value })}
                placeholder="Kode (mis. DEPT-PRD)"
                className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
              />
              <input
                required
                value={newDeptForm.name}
                onChange={(e) => setNewDeptForm({ ...newDeptForm, name: e.target.value })}
                placeholder="Nama Departemen"
                className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
              />
              <input
                required
                value={newDeptForm.costCenter}
                onChange={(e) => setNewDeptForm({ ...newDeptForm, costCenter: e.target.value })}
                placeholder="Cost Center (mis. CC-310)"
                className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
              />
              <input
                required
                value={newDeptForm.profitCenter}
                onChange={(e) => setNewDeptForm({ ...newDeptForm, profitCenter: e.target.value })}
                placeholder="Profit Center (mis. PC-300)"
                className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono"
              />
              <input
                required
                value={newDeptForm.branchName}
                onChange={(e) => setNewDeptForm({ ...newDeptForm, branchName: e.target.value })}
                placeholder="Cabang"
                className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
              />
              <input
                required
                value={newDeptForm.locationName}
                onChange={(e) => setNewDeptForm({ ...newDeptForm, locationName: e.target.value })}
                placeholder="Lokasi Fisik"
                className="bg-[#080B10] border border-[#273342] rounded-lg px-3 py-2 text-[#F1F5F9]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-[#182230] hover:bg-[#398BFF] border border-[#273342] text-white text-xs font-semibold cursor-pointer"
            >
              Simpan Departemen
            </button>
          </form>

          {/* Add Asset Category & Period */}
          <div className="space-y-5">
            <form
              onSubmit={handleCreateCategory}
              className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2 border-b border-[#273342] pb-2">
                <Boxes className="w-4 h-4 text-[#19C7D9]" />
                <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                  Tambah Kategori Aset Tetap
                </h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <input
                  required
                  value={newCatForm.code}
                  onChange={(e) => setNewCatForm({ ...newCatForm, code: e.target.value })}
                  placeholder="Kode (EQP)"
                  className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-2 text-[#F1F5F9] font-mono"
                />
                <input
                  required
                  value={newCatForm.name}
                  onChange={(e) => setNewCatForm({ ...newCatForm, name: e.target.value })}
                  placeholder="Nama Kategori"
                  className="col-span-2 bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-2 text-[#F1F5F9]"
                />
                <input
                  required
                  type="number"
                  value={newCatForm.defaultUsefulLifeMonths}
                  onChange={(e) =>
                    setNewCatForm({ ...newCatForm, defaultUsefulLifeMonths: e.target.value })
                  }
                  placeholder="Bln"
                  className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-lg bg-[#182230] hover:bg-[#398BFF] border border-[#273342] text-white text-xs font-semibold cursor-pointer"
              >
                Simpan Kategori Aset
              </button>
            </form>

            <form
              onSubmit={handleCreatePeriod}
              className="bg-[#121923] border border-[#273342] rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2 border-b border-[#273342] pb-2">
                <CalendarPlus className="w-4 h-4 text-[#19C7D9]" />
                <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
                  Buka Periode Akuntansi Baru
                </h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  required
                  value={newPeriodForm.periodCode}
                  onChange={(e) =>
                    setNewPeriodForm({ ...newPeriodForm, periodCode: e.target.value })
                  }
                  placeholder="YYYY-MM"
                  className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-2 text-[#F1F5F9] font-mono-num"
                />
                <input
                  required
                  type="date"
                  value={newPeriodForm.startDate}
                  onChange={(e) => setNewPeriodForm({ ...newPeriodForm, startDate: e.target.value })}
                  className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-2 text-[#F1F5F9] font-mono-num"
                />
                <input
                  required
                  type="date"
                  value={newPeriodForm.endDate}
                  onChange={(e) => setNewPeriodForm({ ...newPeriodForm, endDate: e.target.value })}
                  className="bg-[#080B10] border border-[#273342] rounded-lg px-2.5 py-2 text-[#F1F5F9] font-mono-num"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-lg bg-[#182230] hover:bg-[#398BFF] border border-[#273342] text-white text-xs font-semibold cursor-pointer"
              >
                Buka Periode Baru
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
