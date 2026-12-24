"use client";

import { DAILY_CALL_PLAN_COLUMNS, ASP_CODE_REGION_MAP, isScheduledStatus, type DailyCallPlanColumn } from "@opencall/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  getCustomerEmailWoSummary,
  type InboundEmailWoSummary,
} from "../lib/customerEmailApiClient";
import { ColumnFilterDropdown } from "../components/ColumnFilterDropdown";
import { AppHeader, closeOpenDetailsOnOutsideClick } from "../components/AppHeader";
import { HistoryDrawer } from "../components/HistoryDrawer";
import { MetricsGrid, type MetricsGridItem } from "../components/MetricsGrid";
import { StatusPill } from "../components/StatusPill";
import { UploadDrawer } from "../components/UploadDrawer";
import { RTPLStatusDropdown, buildStatusGroups, type StatusGroup } from "../components/RTPLStatusDropdown";
import { DebouncedSearchInput } from "../components/DebouncedSearchInput";
import { VirtualTbody } from "../components/VirtualTbody";
import {
  LayoutGrid, FolderCheck, LineChart, Activity, Timer, Layers, Map as MapIcon, Zap, TrendingUp,
  Table, Wrench, FileText, Users, UserPlus, ShieldCheck, Tag, Upload, ScrollText,
  RefreshCw, LogOut, MapPin, Truck, Cctv, FileSpreadsheet, UserSearch,
} from "lucide-react";
import LiveTrackingSection from "../features/dashboard/components/LiveTrackingSection";
import ReportsPage from "../features/reports/ReportsPage";
import { CustomerCheckStatusPage } from "../features/customerCheck/CustomerCheckStatusPage";
import { canSeeDeliveryChallans } from "../lib/deliveryChallanAccess";
import { useColumnFilters } from "../lib/useColumnFilters";
import { findFinalSessionForDay } from "../lib/dayReportSession";
import {
  reportHasDistanceValues,
  withDistanceAvailability,
} from "../lib/distanceColumn";
import {
  MANUAL_ENTRY_REQUIRED,
  CISS_PRODUCT_LINE,
  PRINT_SEGMENT,
  PRINT_INSTALLATION_WO_OTC_CODE,
  TRADE_WO_OTC_CODE_KEYWORD,
  LAST_HISTORY_SESSION_KEY,
  RTPL_MODAL_DETAIL_LIMIT,
  RTPL_STATUS_CHANGE_LIMIT,
  PIVOT_LOCATION_OPTIONS,
  CHANGE_FIELD_LABELS,
} from "../features/dashboard/constants";
import type {
  SourceKey,
  FileField,
  ChangeType,
  ReportRow,
  PrintCaseFilter,
  RtplCaseScope,
  ManualCarryForwardField,
  ReportRowPatchValues,
  RtplWipPivotColumn,
  RtplWipPivotRow,
  RtplWipPivot,
} from "../features/dashboard/types";
import {
  isTradeCase,
  isCissCase,
  isPcCase,
  isPrintCase,
  isPrintInstallationCase,
  isPrintFixCase,
  isRcaCase,
  isConsumerCase,
  isWarrantyCase,
  calculateRegionStats,
  buildRtplWipAgingPivot,
  todayIsoDate,
  dateIsoInIst,
  formatDisplayDateTime,
  formatRtplChangeTime,
  parseEditableDateTime,
  sortRowsByWipAging,
  tableColumnClassName,
  formatNumber,
  formatRtplStatusValue,
  formatComparisonValue,
  countManualRequiredCells,
  rowMatchesRecordSearch,
  batchIdBySource,
  formatFieldList,
  computeOperationalHealth,
} from "../features/dashboard/utils";
import {
  isScheduledRemarkTriggered,
  scheduledRemarkPreviewValue,
} from "../features/dashboard/utils/scheduledRemarkPreview";
import {
  isAutoSwitchCandidate,
  retainedAspSelection,
  shouldApplyReportRefresh,
} from "../features/dashboard/utils/reportRefresh";
import { engineersForAspCode } from "../features/dashboard/utils/engineerScope";
import {
  closedCountForPeriod,
  useClosedCallsPeriod,
} from "../features/dashboard/utils/closedCallsPeriod";

import {
  ChangeTypeBadge,
  CarryForwardBadge,
  CarryForwardSummaryPanel,
  ComparisonSummaryPanel,
  DashboardToggles,
  ClosedCallLedger,
  ClosedCallsDashboardView,
  PartsCatalogPage,
  QuotationsPage,
  DeliveryChallansPage,
  CameraMonitoringPage,
  MatchPreviewSection,
  RTPLTimeModal,
  ProductivityPage,
  RegionDayStatusBar,
  RegionEodQuickAction,
  RTPLDashboard,
  FlexDashboard,
  VendorDashboard,
  RenewalPipelinePage,
  CustomerEmailsPage,
  CaseTypeCards,
  CustomerSegmentCards,
  RTPLPivotTable,
  RegionBreakdown,
  EditRecordModal,
  OverviewCharts,
  TNViewStatusPage,
  SLATatPage,
  FlexEodBodPage,
  CaseDetailDrawer,
} from "../features/dashboard/components";
import {
  useRecordRowSets,
  useRegionAnalytics,
  useKpiMetrics,
  useRtplPivot,
  useRtplAnalytics,
  useProductivityAnalytics,
  useExportRows,
  useFieldezSla,
} from "../features/dashboard/hooks";
import { slaTicketKey } from "../lib/fieldezSlaApiClient";
import { SlaCell } from "../features/dashboard/components/SlaCell";
import {
  FILTERABLE_COLUMNS,
  type WipAgingSortDirection,
} from "../lib/columnFilter";
import logoIcon from "./icon.png";
import {
  generateReport,
  getDatabaseHealth,
  getRuntimeHealth,
  login,
  previewMatches,
  updateReportRow,
  getRtplStatusChanges,
  uploadReports,
  type DatabaseHealthResponse,
  type EditedReportRowResponse,
  type GeneratedReportResponse,
  type LoginResponse,
  type MatchPreviewResponse,
  type RuntimeHealthResponse,
  type UploadBatch,
  type UploadResponse,
  type ReportHistorySession,
  type RtplStatusChange,
  getReportHistory,
  getReportHistoryById,
  renameReportHistory,
  deleteReportHistory,
  deleteReportRow,
  getEngineersDropdown,
  getRtplStatusesDropdown,
  getRegionEodState,
  getProductivityRange,
  closeRegionEod,
  reopenRegionEod,
  type RegionEodStateResponse,
  type ProductivityCallDayDetail,
  type RegionProductivityRangeEntry,
  isApiAuthError,
} from "../lib/apiClient";
import type { DropdownEngineer } from "../lib/api/types";
import { listAdminRegions } from "../lib/adminApiClient";
import { LoginScreen, SessionLoadingScreen } from "../features/auth/LoginScreen";
import { BusyOverlay } from "../components/ui/BoxesLoader";
import AdminEngineersPage from "./admin/engineers/page";
import { getRecordLayout } from "../lib/recordLayoutApiClient";
import { AdminRtplStatusesManager } from "../components/AdminRtplStatusesManager";
import { WarrantyLookupManager } from "../components/WarrantyLookupManager";
import {
  downloadReportAsXlsx,
  downloadReportAsExcel,
  downloadRegionSummaryExcel,
  downloadEngineerProductivityExcel,
} from "../lib/excelExport";
// xlsx / xlsx-js-style are ~1MB+ and only needed when the user exports. They are
// loaded lazily (dynamic import) at export time so they stay out of the initial
// page bundle and don't slow first paint after login.
import {
  ALL_REGIONS_FILTER,
  buildFlexOperationalAnalytics,
  buildOverallWoOtcBreakdown,
  buildRtplTimeCards,
  filterRowsByRegion,
  hasRequestToCancelFlexStatus,
  isRecordsPageVisibleRow,
  isTodayCallPlanVisibleRow,
  reportWithRows,
  RTPL_CARRY_FORWARD_TIME_CARD_ID,
  type RtplTimeCardId,
} from "../lib/reportDashboardAnalytics";
import { getLatestCompletedReportSession } from "../lib/reportHistorySelection";
import { applyStatusBuckets } from "../lib/statusBucketsClient";
import { AcerCallsPasteModal } from "../features/brandCalls/AcerCallsPasteModal";
import { AcerWhatsappButton } from "../features/acerWhatsapp/AcerWhatsappButton";
import { AcerCallsManager } from "../features/brandCalls/AcerCallsManager";
import { ClosedCallsBrandTabs } from "../features/acerClosedCalls/ClosedCallsBrandTabs";
import {
  RenderwaysTicketsGate,
  RenderwaysTicketTab,
} from "../features/renderwaysTickets/RenderwaysTicketsGate";
import { WiproCallsGate } from "../features/wiproCalls/WiproCallsGate";
import { WiproCallsProvider, WiproTab } from "../features/wiproCalls/WiproTab";
import {
  ACER_RECORD_COLUMNS,
  reportForBrand,
  rowBrand,
  type RecordsBrand,
} from "../features/brandCalls/brandRecords";
import {
  closeSpecialAccessRegionEod,
  fetchSpecialAccessReport,
  fetchSpecialAccessReportDates,
  getSpecialAccessRtplStatusChanges,
  getSpecialAccessEngineersDropdown,
  getSpecialAccessRecordLayout,
  getSpecialAccessProductivityRange,
  getSpecialAccessRegionEodState,
  getSpecialAccessRtplStatusesDropdown,
  updateSpecialAccessReportRow,
} from "../lib/specialAccessApiClient";

// Phase 2: dashboard/analytics types moved to features/dashboard/types.

const SOURCE_LABELS: Record<SourceKey, string> = {
  FLEX_WIP: "Flex WIP",
  RENDERWAYS: "Renderways",
  CALL_PLAN: "Call Plan",
};

// A ticket whose Renderways "current status aging" is this many days (or more)
// is surfaced in the stale-status banner at the top of the records page. Backed
// by row.enriched.current_status_aging.
const STALE_FLEX_THRESHOLD_DAYS = 2;

// How often to re-read the admin-managed RTPL status vocabulary. It is a few
// dozen rows, and the cost of it being stale is a picker offering statuses the
// admin has retired, so a slow poll is the right trade.
const RTPL_STATUS_REFRESH_MS = 5 * 60 * 1000;

// localStorage key for persisting which records-table columns are hidden.
const HIDDEN_COLUMNS_STORAGE_KEY = "opencall.records.hiddenColumns";

// localStorage key for persisting the active workspace view so a page refresh
// keeps the user where they were instead of dropping back to the dashboard.
const WORKSPACE_VIEW_STORAGE_KEY = "opencall.workspaceView";
const WORKSPACE_VIEWS = [
  "overview",
  "closed-calls",
  "records",
  // Not a workspace view of its own — Record Format lives in the Admin Console.
  // Kept here only so this union stays in step with AppHeader's WorkspaceView.
  "record-format",
  "parts-catalog",
  "quotations",
  "delivery-challans",
  "rtpl",
  "rtpl-dashboard",
  "pivot",
  "flex",
  "productivity",
  "tn-view-status",
  "sla-tat",
  "flex-eod-bod",
  "admin-engineers",
  "admin-rtpl-statuses",
  "warranty",
  "customer-emails",
  "renewal-pipeline",
  "customer-check-status",
  "vendor-dashboard",
  "live-tracking",
  "camera-monitoring",
  "reports",
] as const;
type WorkspaceView = (typeof WORKSPACE_VIEWS)[number];

// Columns that can never be hidden from the records table. "Ticket ID" is the
// frozen-left identifier column and "S.no" is the row index.
const ALWAYS_VISIBLE_COLUMNS = new Set<string>(["S.no", "Ticket ID"]);

const FILE_FIELDS: Array<{
  field: FileField;
  source: SourceKey;
  label: string;
  required: boolean;
  multiple?: boolean;
}> = [
  { field: "flexWipReport", source: "FLEX_WIP", label: "FieldEZ Report", required: true },
  { field: "renderwaysReport", source: "RENDERWAYS", label: "Flex Mail Report", required: false, multiple: true },
  { field: "callPlan", source: "CALL_PLAN", label: "Call Plan Reports", required: false, multiple: true },
];

// Phase 1: scalar constants moved to features/dashboard/constants.




// Phase 3: case-classification, WO-OTC, sort, and pure helpers moved to
// features/dashboard/utils.

// Phase 3: PC/Print/Install/Consumer/Warranty classification moved to
// features/dashboard/utils/caseClassification.

// Phase 2: RegionStats and RtplWipPivot* interfaces moved to
// features/dashboard/types.

// Phase 3: pivot helpers moved to features/dashboard/utils/pivotUtils.

// Phase 3: getOtcSortWeight moved to features/dashboard/utils/regionUtils.


const MANUAL_FIELD_BY_COLUMN: Partial<Record<string, ManualCarryForwardField>> = {
  "RTPL status": "rtpl_status",
  "Current Remarks": "remarks",
  Segment: "segment",
  Engineer: "engineer",
  Location: "location",
  "Case Created Time": "case_created_time",
  "Status Aging": "status_aging",
  "HP Owner Status": "hp_owner_status",
  "Customer Mail": "customer_mail",
  RCA: "rca",
};


const EDITABLE_COLUMN_API_FIELD: Partial<Record<string, string>> = {
  // Both statuses are editable: "RTPL status" is the Morning (BOD) column and
  // "Evening status" is the Evening (EOD) column.
  "RTPL status": "rtpl_status",
  "Evening status": "evening_rtpl_status",
  "Current Remarks": "remarks",
  Segment: "segment",
  Engineer: "engineer",
  Location: "location",
  "Case Created Time": "case_created_time",
  "Status Aging": "status_aging",
  "HP Owner Status": "hp_owner_status",
  "Customer Mail": "customer_mail",
  RCA: "rca",
  Part: "part",
};

// Phase 2: ReportRowPatchValues moved to features/dashboard/types.

const EDITED_RESPONSE_COLUMN: Partial<
  Record<string, keyof Pick<
    EditedReportRowResponse,
    | "rtplStatus"
    | "eveningRtplStatus"
    | "segment"
    | "engineer"
    | "location"
    | "caseCreatedTime"
    | "statusAging"
    | "hpOwnerStatus"
    | "customerMail"
    | "rca"
    | "remarks"
    | "part"
  >>
> = {
  "RTPL status": "rtplStatus",
  "Evening status": "eveningRtplStatus",
  "Current Remarks": "remarks",
  Segment: "segment",
  Engineer: "engineer",
  Location: "location",
  "Case Created Time": "caseCreatedTime",
  "Status Aging": "statusAging",
  "HP Owner Status": "hpOwnerStatus",
  "Customer Mail": "customerMail",
  RCA: "rca",
  Part: "part",
};



export default function DashboardPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<LoginResponse | null>(null);
  // Vendor-access logins belong in the isolated /vendor portal, never the main
  // workspace. If one is ever restored or logs in here, bounce it out immediately.
  // (Regular / special-access sessions are completely unaffected.)
  useEffect(() => {
    if (
      session?.user?.role === "VENDOR_ACCESS" &&
      typeof window !== "undefined"
    ) {
      window.location.replace("/vendor");
    }
  }, [session]);
  // --- Special-access session (scoped login, not a users row) ---
  // All special-access behaviour is gated behind `isSpecialAccess`, so regular
  // SUPER_ADMIN / REGION_ADMIN sessions follow exactly the same code paths as before.
  const specialAccess = session?.user?.specialAccess ?? null;
  const isSpecialAccess = session?.user?.role === "SPECIAL_ACCESS";
  // A REGION_ADMIN may be scoped to a subset of sections from the Admin Console.
  // `null`/absent = all sections (the default). SUPER_ADMIN and special-access are
  // never restricted by this — special access has its own `sections` grant below.
  const userSections = session?.user?.accessibleSections ?? null;
  const canSeeSection = (key: string): boolean => {
    if (isSpecialAccess) {
      return specialAccess?.sections?.includes(key) ?? false;
    }
    // Regular users: unrestricted unless this REGION_ADMIN has a section list.
    return userSections === null || userSections.includes(key);
  };
  // Regular users are unaffected. A special-access login may only edit report rows
  // when its permission level is `edit` — the backend enforces this too.
  const canEditRows =
    !isSpecialAccess || specialAccess?.permissionLevel === "edit";

  // A separate "Vendor Dashboard" sidebar section (SUPER_ADMIN only) owns all vendor
  // management + case assignment — kept out of the Records Table entirely.
  const isSuperAdmin = session?.user?.role === "SUPER_ADMIN";

  const [regionId, setRegionId] = useState("");
  // Region an upload is explicitly scoped to. "" = All regions (unscoped full
  // file) — the safe default. Deliberately SEPARATE from `regionId`: that state
  // is seeded from the account and mutated by history restores, which used to
  // silently region-scope uploads and drop other regions' new calls from the
  // report (2026-07-27 incident).
  const [uploadRegionId, setUploadRegionId] = useState("");
  const [uploadRegionOptions, setUploadRegionOptions] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [files, setFiles] = useState<Partial<Record<FileField, File[]>>>({});
  const [upload, setUpload] = useState<UploadResponse | null>(null);
  const [preview, setPreview] = useState<MatchPreviewResponse | null>(null);
  // Region a restored session's batches belong to, so an on-demand match preview asks
  // about the same scope the restore itself used. Never folded into the ambient
  // `regionId`: adopting a restored session's region silently scoped every LATER upload
  // from this tab (2026-07-27 incident).
  const [previewScopeRegionId, setPreviewScopeRegionId] = useState<string | null>(null);
  const [report, setReport] = useState<GeneratedReportResponse | null>(null);
  const [rtplStatusChanges, setRtplStatusChanges] = useState<RtplStatusChange[]>([]);
  const [editingSerialNo, setEditingSerialNo] = useState<number | null>(null);
  const [savingSerialNo, setSavingSerialNo] = useState<number | null>(null);
  const [draftOutput, setDraftOutput] = useState<Record<string, string | number>>({});
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  // Rendered inside the edit modal: the page-level message banner is hidden
  // behind the modal overlay, so failures there would look like a dead Save.
  const [saveError, setSaveError] = useState<string | null>(null);
  const [caseDetailRow, setCaseDetailRow] = useState<ReportRow | null>(null);

  // Region options for the upload drawer. A SUPER_ADMIN gets the full list for
  // the explicit scope picker; a REGION_ADMIN gets only their own region back
  // from the endpoint, used to LABEL the forced scope (server enforces it).
  const sessionRole = session?.user?.role;
  useEffect(() => {
    if (
      !session?.token ||
      (sessionRole !== "SUPER_ADMIN" && sessionRole !== "REGION_ADMIN")
    ) {
      setUploadRegionOptions([]);
      return;
    }
    let cancelled = false;
    listAdminRegions(session.token)
      .then((regions) => {
        if (!cancelled) {
          setUploadRegionOptions(
            regions.map((region) => ({ id: region.id, name: region.name })),
          );
        }
      })
      .catch(() => {
        // Options stay empty: the picker hides and uploads default to All regions.
      });
    return () => {
      cancelled = true;
    };
  }, [session?.token, sessionRole]);

  const draftOutputRef = useRef(draftOutput);
  const hasAutoRestoredHistoryRef = useRef(false);
  // True while the first history fetch after login is in flight. Without it the
  // workspace sat completely blank (no report, no overlay) until /report-history
  // answered — seconds on prod — which users read as the app being stuck.
  const [isLoadingInitialHistory, setIsLoadingInitialHistory] = useState(false);
  const recordsTableWrapRef = useRef<HTMLDivElement | null>(null);
  const recordsScrollTopRef = useRef<HTMLDivElement | null>(null);
  const recordsScrollTopSpacerRef = useRef<HTMLDivElement | null>(null);
  const recordsAreaRef = useRef<HTMLDivElement | null>(null);
  const [engineersList, setEngineersList] = useState<DropdownEngineer[]>([]);
  // Dynamic, admin-managed RTPL status groups. Empty until fetched; the dropdown
  // falls back to the legacy hardcoded groups while empty.
  const [rtplStatusGroups, setRtplStatusGroups] = useState<StatusGroup[]>([]);
  // Flat list of known status names (dynamic if loaded, else legacy) — used to
  // decide whether the current value is a custom free-text entry.
  // No fallback to the hardcoded list: it still names statuses the admin has
  // retired, so falling back to it treated a retired status as a known option.
  // Empty simply means "not loaded yet".
  const rtplStatusFlatOptions: readonly string[] = rtplStatusGroups.flatMap(
    (g) => g.options,
  );
  draftOutputRef.current = draftOutput;

  // Feature A — live auto-remark preview. The backend writes "Scheduled on
  // <today>" into Current Remarks when a save sets a status column to
  // Scheduled (open_call_2 reportRowEditService -> buildScheduledRemark).
  // Mirror that HERE the moment the editor drafts status=Scheduled + an
  // engineer, so the user reviews (and may edit) the exact line BEFORE
  // saving; the save then sends the field's content and the backend keeps a
  // client-supplied remark. The prefill/refresh rules — never clobbering
  // user-typed text — live in scheduledRemarkPreviewValue. Covers BOTH edit
  // surfaces (inline row editor and EditRecordModal) since they share
  // draftOutput. The ref remembers what THIS session injected so an
  // un-triggering change (status moved away from Scheduled, engineer
  // cleared) withdraws only the untouched preview, restoring what the box
  // held before — a hand-typed or persisted remark is never removed.
  const autoRemarkPreviewRef = useRef<{ injected: string; previous: string } | null>(null);
  useEffect(() => {
    if (editingSerialNo === null) {
      autoRemarkPreviewRef.current = null;
      return;
    }
    // Anchored, not positional: this compares the draft against the row's SAVED
    // values to decide whether to inject the auto-remark, so reading a different
    // work order after a report swap would preview the wrong line.
    const editingRow = resolveEditingRow(report, editingSerialNo);
    if (!editingRow) return;

    const triggerInput = {
      draftMorningStatus: draftOutput["RTPL status"],
      draftEveningStatus: draftOutput["Evening status"],
      persistedMorningStatus: editingRow.output["RTPL status"],
      persistedEveningStatus: editingRow.output["Evening status"],
      draftEngineer: draftOutput["Engineer"],
    };
    const currentRemark = String(draftOutput["Current Remarks"] ?? "");

    if (isScheduledRemarkTriggered(triggerInput)) {
      const preview = scheduledRemarkPreviewValue({
        ...triggerInput,
        draftRemark: currentRemark,
        persistedRemark: editingRow.output["Current Remarks"],
      });
      if (preview !== null) {
        autoRemarkPreviewRef.current = { injected: preview, previous: currentRemark };
        setDraftOutput((current) => ({ ...current, "Current Remarks": preview }));
      }
      return;
    }

    const injected = autoRemarkPreviewRef.current;
    autoRemarkPreviewRef.current = null;
    if (injected && currentRemark === injected.injected) {
      setDraftOutput((current) => ({ ...current, "Current Remarks": injected.previous }));
    }
  }, [editingSerialNo, draftOutput, report]);

  const [sidebarWidth, setSidebarWidth] = useState<number>(260);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isResizing, setIsResizing] = useState<boolean>(false);

  // Load sidebar settings on mount
  useEffect(() => {
    try {
      const storedWidth = window.localStorage.getItem("opencall.sidebarWidth");
      if (storedWidth) {
        setSidebarWidth(parseInt(storedWidth, 10));
      }
      const storedCollapsed = window.localStorage.getItem("opencall.sidebarCollapsed");
      if (storedCollapsed) {
        setIsSidebarCollapsed(storedCollapsed === "true");
      }
    } catch (e) {
      console.error("Failed to load sidebar settings", e);
    }
  }, []);

  // Handle resizing mouse events
  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      let newWidth = e.clientX;
      if (newWidth < 120) {
        setIsSidebarCollapsed(true);
        try {
          window.localStorage.setItem("opencall.sidebarCollapsed", "true");
        } catch {}
      } else {
        setIsSidebarCollapsed(false);
        try {
          window.localStorage.setItem("opencall.sidebarCollapsed", "false");
        } catch {}
        if (newWidth > 480) newWidth = 480;
        setSidebarWidth(newWidth);
        try {
          window.localStorage.setItem("opencall.sidebarWidth", String(newWidth));
        } catch {}
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing]);

  const [reportDate, setReportDate] = useState(todayIsoDate());
  const [rtplAnalyticsDate, setRtplAnalyticsDate] = useState(todayIsoDate());
  const [dbHealth, setDbHealth] = useState<DatabaseHealthResponse | null>(null);
  const [runtimeHealth, setRuntimeHealth] =
    useState<RuntimeHealthResponse | null>(null);
  const [isSessionLoaded, setIsSessionLoaded] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedPreviewCategory, setSelectedPreviewCategory] = useState<string | null>(null);

  const [historySessions, setHistorySessions] = useState<ReportHistorySession[]>([]);
  const [isHistoryPanelOpen, setIsHistoryPanelOpen] = useState(false);
  const [isUploadDrawerOpen, setIsUploadDrawerOpen] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
  const [selectedWoOtcCode, setSelectedWoOtcCode] = useState<string | null>(null);
  const [selectedRtplRegion, setSelectedRtplRegion] = useState<string>(ALL_REGIONS_FILTER);
  const [selectedRtplCaseScope, setSelectedRtplCaseScope] = useState<RtplCaseScope>("overall");
  const [selectedPivotCaseScope, setSelectedPivotCaseScope] = useState<RtplCaseScope>("overall");
  const [selectedPivotSegments, setSelectedPivotSegments] = useState<string[] | null>(null);
  const [draftPivotSegments, setDraftPivotSegments] = useState<string[] | null>(null);
  const [isPivotSegmentFilterOpen, setIsPivotSegmentFilterOpen] = useState(false);
  const [selectedPivotLocations, setSelectedPivotLocations] = useState<string[] | null>(null);
  const [draftPivotLocations, setDraftPivotLocations] = useState<string[] | null>(null);
  const [isPivotLocationFilterOpen, setIsPivotLocationFilterOpen] = useState(false);
  const [selectedRtplTimeCardId, setSelectedRtplTimeCardId] = useState<RtplTimeCardId>(
    RTPL_CARRY_FORWARD_TIME_CARD_ID,
  );
  const [selectedRtplModalStatus, setSelectedRtplModalStatus] = useState<string | null>(null);
  const [isRtplTimeModalOpen, setIsRtplTimeModalOpen] = useState(false);
  const [showCissOnly, setShowCissOnly] = useState(false);
  const [showRcaOnly, setShowRcaOnly] = useState(false);
  const [showTradeOnly, setShowTradeOnly] = useState(false);
  const [showClosedOnly, setShowClosedOnly] = useState(false);
  const [showConsumerOnly, setShowConsumerOnly] = useState(false);
  const [showCommercialOnly, setShowCommercialOnly] = useState(false);
  const [showWarrantyOnly, setShowWarrantyOnly] = useState(false);
  const [showNonWarrantyOnly, setShowNonWarrantyOnly] = useState(false);
  const [showPcOnly, setShowPcOnly] = useState(false);
  const [productivityFilterType, setProductivityFilterType] = useState("Specific Date");
  const [selectedProductivityValue, setSelectedProductivityValue] = useState("");
  const [productivityFromDate, setProductivityFromDate] = useState("");
  const [productivityToDate, setProductivityToDate] = useState("");
  // The selected PAST day's final report for the productivity view ("Specific
  // Date" is day-by-day: it reads that day's report, not a created-time cohort).
  const [productivityDayReport, setProductivityDayReport] = useState<GeneratedReportResponse | null>(null);
  // True while a past day's final report is being regenerated in the background.
  // Regeneration is heavy, so without this the table shows the empty "no records"
  // state for the whole wait, which reads as broken. See the fetch effect below.
  const [productivityDayLoading, setProductivityDayLoading] = useState(false);
  const productivityDayReportCacheRef = useRef(new Map<string, GeneratedReportResponse>());
  // Productivity over MORE than one day ("Date Range" / "Specific Month").
  // Each day's productivity is computed from that day's own report, so a range
  // is summed server-side; the browser only ever holds one report and cannot
  // add days together itself. Null until the range has loaded.
  const productivityRangeDetailCacheRef = useRef(
    new Map<
      string,
      { callDays: ProductivityCallDayDetail[]; uniqueCallCount: number }
    >(),
  );
  const [productivityRangeRegions, setProductivityRangeRegions] = useState<
    readonly RegionProductivityRangeEntry[] | null
  >(null);
  const [productivityRangeLoading, setProductivityRangeLoading] = useState(false);
  const [productivityRangeError, setProductivityRangeError] = useState<string | null>(null);
  const productivityRangeCacheRef = useRef(
    new Map<string, readonly RegionProductivityRangeEntry[]>(),
  );

  // RTPL / BOD & EOD "Activity date": picking a past day loads THAT day's final
  // report so the status cards and BOD/EOD tables reflect it, instead of always
  // showing the current report. Mirrors the productivity past-day fetch above.
  const [rtplDayReport, setRtplDayReport] = useState<GeneratedReportResponse | null>(null);
  const [rtplDayLoading, setRtplDayLoading] = useState(false);
  const rtplDayReportCacheRef = useRef(new Map<string, GeneratedReportResponse>());
  // Per-region Final-EOD state for the productivity day on display; closed
  // regions render from their frozen snapshot instead of the live rows.
  const [productivityEodState, setProductivityEodState] =
    useState<RegionEodStateResponse | null>(null);
  const [eodBusyRegionId, setEodBusyRegionId] = useState<string | null>(null);
  const [tnFilterType, setTnFilterType] = useState("Today");
  const [selectedTnValue, setSelectedTnValue] = useState("");
  const [eodBodFilterType, setEodBodFilterType] = useState("Today");
  const [selectedEodBodValue, setSelectedEodBodValue] = useState("");
  const [tnViewMode, setTnViewMode] = useState<"BOD" | "EOD">("EOD");
  const [eodBodViewMode, setEodBodViewMode] = useState<"BOD" | "EOD">("EOD");
  const [printCaseFilter, setPrintCaseFilter] = useState<PrintCaseFilter | null>(null);
  const [wipAgingSort, setWipAgingSort] = useState<WipAgingSortDirection | null>(null);
  const [recordsSearchQuery, setRecordsSearchQuery] = useState("");
  // View-only column visibility (Excel/ERP-style). Hidden columns are removed
  // from the rendered table only — exports always output the full column set.
  // "S.no" and "Ticket ID" are always visible (Ticket ID may be frozen-left).
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set());
  // The user's saved per-user records-column layout (ordered, visible-only), or
  // null when they use the default full layout. Drives visibleColumns + export.
  const [recordLayout, setRecordLayout] = useState<string[] | null>(null);
  const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
  // Whether the records table is expanded to a full-screen overlay.
  const [isRecordsTableMaximized, setIsRecordsTableMaximized] = useState(false);
  const columnsMenuRef = useRef<HTMLDivElement | null>(null);
  // Full-screen toolbar dropdowns (Export / Final EOD). Same <details>
  // pattern as the header Export menu; closed on outside pointerdown via the
  // shared AppHeader helper (refs are null while not maximized — handled).
  const fsExportDetailsRef = useRef<HTMLDetailsElement | null>(null);
  const fsEodDetailsRef = useRef<HTMLDetailsElement | null>(null);
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      closeOpenDetailsOnOutsideClick(
        [fsExportDetailsRef.current, fsEodDetailsRef.current],
        event.target instanceof Node ? event.target : null,
      );
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);
  // Whether the stale-Flex-Status "View all" details modal is open.
  const [isStaleModalOpen, setIsStaleModalOpen] = useState(false);
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>("overview");
  // Records shows one brand at a time: HP (the Flex calls) or Acer (calls a
  // SUPER_ADMIN pastes in). See features/brandCalls.
  const [recordsBrand, setRecordsBrand] = useState<RecordsBrand>("HP");
  const [isAcerPasteOpen, setIsAcerPasteOpen] = useState(false);
  const [brandNotice, setBrandNotice] = useState<string | null>(null);
  const isAcerRecords = workspaceView === "records" && recordsBrand === "ACER";
  // The Acer tab shows either today's open calls (the records table) or every Acer
  // call ever entered, open and closed, with Reopen / Edit / Delete.
  const [acerView, setAcerView] = useState<"open" | "all">("open");
  const recordsSubView: "open" | "all" = recordsBrand === "ACER" ? acerView : "open";

  // --- Mail against a work order -------------------------------------------------------
  //
  // Which WOs the customer has written about, keyed by ticket id, so a report row can say
  // so without a request of its own. Fetched once per visit to the records table rather
  // than per row: a report is hundreds of rows and most have no mail at all.
  const [woMail, setWoMail] = useState<Map<string, InboundEmailWoSummary>>(new Map());
  // Set from a row's marker; the emails view reads it and shows that WO's mail only.
  const [mailTicketFilter, setMailTicketFilter] = useState<string | null>(null);

  useEffect(() => {
    // Only for the table that shows it. A failure leaves the map empty, which simply
    // means no markers — a report must not fail to render because the mailbox is down.
    if (workspaceView !== "records" || !session?.token) return;
    let cancelled = false;
    void getCustomerEmailWoSummary(session.token)
      .then((rows) => {
        if (cancelled) return;
        setWoMail(new Map(rows.map((r) => [r.ticketId.toUpperCase(), r])));
      })
      .catch(() => {
        /* markers are an extra; the report stands without them */
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceView, session?.token]);
  // Restore the last-used view after mount (kept out of the useState initializer
  // to avoid an SSR/hydration mismatch — matches the hiddenColumns pattern).
  const hasRestoredWorkspaceViewRef = useRef(false);
  useEffect(() => {
    if (hasRestoredWorkspaceViewRef.current) return;
    hasRestoredWorkspaceViewRef.current = true;
    try {
      const stored = window.localStorage.getItem(WORKSPACE_VIEW_STORAGE_KEY);
      if (stored && (WORKSPACE_VIEWS as readonly string[]).includes(stored)) {
        setWorkspaceView(stored as WorkspaceView);
      }
    } catch {
      /* storage unavailable (private mode); keep default */
    }
  }, []);
  // Persist the active view so a refresh returns to the same page.
  useEffect(() => {
    try {
      window.localStorage.setItem(WORKSPACE_VIEW_STORAGE_KEY, workspaceView);
    } catch {
      /* non-fatal */
    }
  }, [workspaceView]);
  const [pivotActiveStatus, setPivotActiveStatus] = useState<string | null>(null);
  const [pivotActiveWipAging, setPivotActiveWipAging] = useState<string | null>(null);

  useEffect(() => {
    setPivotActiveStatus(null);
    setPivotActiveWipAging(null);
  }, [workspaceView, report?.reportId, selectedPivotSegments, selectedPivotLocations, selectedPivotCaseScope]);
  const [showDayOverDayComparison, setShowDayOverDayComparison] = useState(false);
  const [showMatchPreviewSection, setShowMatchPreviewSection] = useState(false);
  const [showManualCarryForward, setShowManualCarryForward] = useState(false);
  const [showCaseTypeOverview, setShowCaseTypeOverview] = useState(false);
  const [showCustomerSegmentSplit, setShowCustomerSegmentSplit] = useState(false);
  const [showClosedCallLedger, setShowClosedCallLedger] = useState(false);
  const [showUploadBatches, setShowUploadBatches] = useState(false);

  // BOD fixed time: ISO string when user clicked "Fix BOD"; null = not yet fixed.
  // Stored in sessionStorage so it persists across re-renders but resets on new tab.
  const [bodFixedTime, setBodFixedTime] = useState<string | null>(() => {
    try { return window.sessionStorage.getItem("opencall.bodFixedTime") ?? null; } catch { return null; }
  });

  // BOD snapshot: frozen ticketId → rtplStatus map captured at the moment Fix BOD is clicked.
  // Once set, BOD counts are derived from this frozen snapshot — never recalculated.
  // Stored in sessionStorage so it survives re-renders but resets on new tab/day.
  const [bodSnapshot, setBodSnapshot] = useState<Record<string, string> | null>(() => {
    try {
      const stored = window.sessionStorage.getItem("opencall.bodSnapshot");
      return stored ? (JSON.parse(stored) as Record<string, string>) : null;
    } catch { return null; }
  });

  // Reset BOD fix if a different report is loaded or a different analytics date is selected
  useEffect(() => {
    if (!report?.reportId) return;
    try {
      const storedReportId = window.sessionStorage.getItem("opencall.bodFixedReportId");
      const storedDate = window.sessionStorage.getItem("opencall.bodFixedDate");
      const currentReportId = String(report.reportId);
      const currentDate = rtplAnalyticsDate || "";

      if (
        (storedReportId && storedReportId !== currentReportId) ||
        (storedDate && storedDate !== currentDate)
      ) {
        setBodFixedTime(null);
        setBodSnapshot(null);
        window.sessionStorage.removeItem("opencall.bodFixedTime");
        window.sessionStorage.removeItem("opencall.bodSnapshot");
        window.sessionStorage.removeItem("opencall.bodFixedReportId");
        window.sessionStorage.removeItem("opencall.bodFixedDate");
      }
    } catch { /* non-fatal */ }
  }, [report?.reportId, rtplAnalyticsDate]);


  useEffect(() => {
    if (recordsAreaRef.current) {
      recordsAreaRef.current.classList.remove("summaryHidden");
    }
    if (recordsTableWrapRef.current) {
      recordsTableWrapRef.current.scrollTop = 0;
    }
  }, [workspaceView, report?.reportId]);

  // Restore persisted column visibility on mount (ERP convenience). Falls back
  // to "all visible" on any parse error or missing key.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(HIDDEN_COLUMNS_STORAGE_KEY);
      if (!stored) return;
      const parsed: unknown = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        const restored = parsed.filter(
          (c): c is string =>
            typeof c === "string" && !ALWAYS_VISIBLE_COLUMNS.has(c),
        );
        if (restored.length > 0) {
          setHiddenColumns(new Set(restored));
        }
      }
    } catch {
      /* ignore malformed storage */
    }
  }, []);

  // Persist column visibility whenever it changes.
  useEffect(() => {
    try {
      window.localStorage.setItem(
        HIDDEN_COLUMNS_STORAGE_KEY,
        JSON.stringify([...hiddenColumns]),
      );
    } catch {
      /* storage may be unavailable (private mode); non-fatal */
    }
  }, [hiddenColumns]);

  // Close the Columns visibility menu on outside pointerdown or Escape.
  useEffect(() => {
    if (!isColumnsMenuOpen) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (target && columnsMenuRef.current?.contains(target)) {
        return;
      }
      setIsColumnsMenuOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsColumnsMenuOpen(false);
      }
    }

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isColumnsMenuOpen]);

  // Exit the full-screen records table on Escape.
  useEffect(() => {
    if (!isRecordsTableMaximized) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsRecordsTableMaximized(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isRecordsTableMaximized]);

  // The ASP/region currently selected, READ (never depended on) by the
  // report-change reset below — listing it as a dependency would make the reset
  // fire on the user's own selection and immediately undo it.
  const selectedRegionRef = useRef(selectedRegion);
  selectedRegionRef.current = selectedRegion;

  // Who the retained ASP selection belongs to. The reset effect also depends on
  // `session`, so without this a different user signing in on the same tab would
  // inherit the previous user's filter.
  const retainedSelectionUserIdRef = useRef<string | null>(null);
  /** Set when a drill-down is about to swap the report on purpose. */
  const drillDownRestoreRef = useRef(false);

  useEffect(() => {
    // A drill-down that deliberately loaded another day's report is NOT a fresh
    // report to start clean on: it arrives carrying the region, the day and the
    // ticket filter it wants. Clearing here undid all of that — the first click
    // from Engineer Productivity on a past day landed on Records correctly, and
    // sent the productivity date back to today on the way, so returning to the
    // page showed today and the drill-down had to be done twice. The ref is
    // consumed on the first report change it sees, so an ordinary swap after it
    // still resets.
    if (drillDownRestoreRef.current) {
      drillDownRestoreRef.current = false;
      retainedSelectionUserIdRef.current = session?.user?.id ?? null;
      return;
    }

    const isRegionAdmin = session?.user?.role === "REGION_ADMIN";

    // A report SWAP must not silently drop the ASP the user is working in.
    // reportId changes on its own every time a newer report becomes the latest
    // (the FieldEZ worker creates one per changed file, and the special-access
    // poll follows the newest one), so resetting to "All ASP Codes" mid-shift
    // reads as the filter un-filtering itself — worst of all in full screen,
    // where that dropdown is the only region control there is.
    //
    // The selection is kept even when the incoming report carries NO rows for
    // it. That case is not rare — a region-scoped or partial Flex upload yields
    // a report without the ASP — and the old "only if the report still covers
    // it" guard quietly reintroduced the very jump this effect exists to
    // prevent. An empty grid under the user's own ASP is honest; silently
    // showing every region's calls while the user believes they are scoped is
    // not. Only an explicit change of the dropdown clears the selection.
    const previousSelectionUserId = retainedSelectionUserIdRef.current;
    const currentUserId = session?.user?.id ?? null;
    retainedSelectionUserIdRef.current = currentUserId;
    const isSameUserAsSelection =
      previousSelectionUserId !== null && previousSelectionUserId === currentUserId;

    const retainedRegion = isSameUserAsSelection
      ? retainedAspSelection(selectedRegionRef.current, ALL_REGIONS_FILTER)
      : null;

    const initialRegion = retainedRegion
      ? retainedRegion
      : isRegionAdmin && report?.regionBreakdown?.[0]?.aspCode
        ? report.regionBreakdown[0].aspCode
        : null;

    setSelectedRegion(initialRegion);
    setSelectedWoOtcCode(null);
    setSelectedRtplRegion(initialRegion && initialRegion !== "ALL" ? initialRegion : ALL_REGIONS_FILTER);
    setSelectedRtplCaseScope("overall");
    setSelectedPivotCaseScope("overall");
    setSelectedPivotSegments(null);
    setDraftPivotSegments(null);
    setIsPivotSegmentFilterOpen(false);
    setSelectedPivotLocations(null);
    setDraftPivotLocations(null);
    setIsPivotLocationFilterOpen(false);
    setSelectedRtplTimeCardId(RTPL_CARRY_FORWARD_TIME_CARD_ID);
    setSelectedRtplModalStatus(null);
    setIsRtplTimeModalOpen(false);
    setShowCissOnly(false);
    setShowRcaOnly(false);
    setShowTradeOnly(false);
    setShowClosedOnly(false);
    setShowConsumerOnly(false);
    setShowCommercialOnly(false);
    setShowWarrantyOnly(false);
    setShowNonWarrantyOnly(false);
    setShowPcOnly(false);
    setPrintCaseFilter(null);
    setProductivityFilterType("Specific Date");
    setSelectedProductivityValue("");
    setProductivityFromDate("");
    setProductivityToDate("");
    setTnFilterType("Today");
    setSelectedTnValue("");
    setEodBodFilterType("Today");
    setSelectedEodBodValue("");
    setTnViewMode("EOD");
    setEodBodViewMode("EOD");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report?.reportId, session]);

  // What FieldEZ promised about each open call. Loaded for the two views that show it and
  // for nothing else — it is one request per session on a page that already makes plenty.
  const fieldezSla = useFieldezSla(
    session?.token,
    workspaceView === "sla-tat" || workspaceView === "records",
  );

  // HP and Acer calls share the report. Records shows the chosen tab's brand;
  // Engineer Productivity takes both (it splits them itself); every other view —
  // the dashboards, RTPL, pivots, Flex — is about HP and sees HP rows only.
  const brandScopedReport = useMemo(
    () =>
      reportForBrand(
        report,
        workspaceView === "records" ? recordsBrand : workspaceView === "productivity" ? null : "HP",
      ),
    [report, workspaceView, recordsBrand],
  );
  // Open calls per brand, for the tab labels.
  const brandRowCounts = useMemo(() => {
    const counts: Record<RecordsBrand, number> = { HP: 0, ACER: 0 };
    for (const row of report?.rows ?? []) {
      if (isRecordsPageVisibleRow(row)) counts[rowBrand(row)] += 1;
    }
    return counts;
  }, [report]);

  // Phase 5: record row-set memos moved to features/dashboard/hooks/useRecordRowSets.
  const {
    activeRows,
    cissRows,
    pcRows,
    printInstallationRows,
    printFixRows,
    rcaRows,
    tradeRows,
    closedRows,
    closedTodayRows,
    consumerRows,
    commercialRows,
    warrantyRows,
    nonWarrantyRows,
    tableBaseRows,
    regionFilteredRows,
    searchScopeRows,
  } = useRecordRowSets({
    report: brandScopedReport,
    showClosedOnly,
    showConsumerOnly,
    showCommercialOnly,
    showWarrantyOnly,
    showNonWarrantyOnly,
    showCissOnly,
    showRcaOnly,
    showTradeOnly,
    showPcOnly,
    printCaseFilter,
    selectedRegion,
    selectedWoOtcCode,
  });


  // Phase 5: RTPL/WIP pivot memos moved to features/dashboard/hooks/useRtplPivot.
  const {
    pivotCaseRows,
    pivotBaseRows,
    rtplWipPivot,
    draftPivotSegmentSet,
    draftPivotLocationSet,
    pivotAllSegmentCount,
    pivotLocationOptions,
    pivotAllLocationCount,
    availableLocationValues,
  } = useRtplPivot({
    activeRows,
    selectedPivotCaseScope,
    selectedPivotLocations,
    selectedPivotSegments,
    draftPivotSegments,
    draftPivotLocations,
  });

  const appliedPivotSegmentLabel =
    selectedPivotSegments === null
      ? "All Segments"
      : selectedPivotSegments.length === 0
        ? "No Segments"
        : selectedPivotSegments.length === 1
          ? selectedPivotSegments[0]
          : `${selectedPivotSegments.length} Segments`;

  const pivotSegmentFilterActive = selectedPivotSegments !== null;

  const appliedPivotLocationLabel =
    selectedPivotLocations === null
      ? availableLocationValues.length === 1
        ? PIVOT_LOCATION_OPTIONS.find((option) => option.value === availableLocationValues[0])?.label ?? "All Locations"
        : "All Locations"
      : selectedPivotLocations.length === 0
        ? "No Locations"
        : selectedPivotLocations.length === 1
          ? PIVOT_LOCATION_OPTIONS.find((option) => option.value === selectedPivotLocations[0])?.label ?? selectedPivotLocations[0]
          : `${selectedPivotLocations.length} Locations`;

  const pivotLocationFilterActive = selectedPivotLocations !== null;





  // Phase 5: region-analytics memos moved to features/dashboard/hooks/useRegionAnalytics.
  const {
    activeRegionBreakdown,
    caseTypeRegionBreakdown,
    overallStats,
    overallWoOtcBreakdown,
    overallClosedCount,
    closedRegionBreakdown,
  } = useRegionAnalytics({ activeRows, report });

  /**
   * What the sidebar badge counts: closures in the period the Closed Calls page is
   * currently showing, with the all-time ledger beside it as the smaller figure.
   *
   * The badge used to show `overallClosedCount` alone. That number is the whole ledger —
   * a closed ticket is re-stamped CLOSED into every later report and nothing prunes it —
   * so it only ever grows and answered a question nobody was asking. Reading the same
   * persisted period the page owns means the two can never disagree, and the count keeps
   * up while the page is open because same-key instances of the stored state are kept in
   * step with each other.
   */
  const closedCallsPeriod = useClosedCallsPeriod();
  const closedInPeriodCount = useMemo(
    () =>
      closedCountForPeriod({
        rows: closedRows,
        preset: closedCallsPeriod.periodPreset,
        rowInPeriod: closedCallsPeriod.rowInPeriod,
        allTimeCount: overallClosedCount,
      }),
    [
      closedRows,
      closedCallsPeriod.periodPreset,
      closedCallsPeriod.rowInPeriod,
      overallClosedCount,
    ],
  );

  // Days that actually have a completed report — the productivity "Specific
  // Date" dropdown offers these (day-by-day flow), not case-creation dates.
  const historyReportDates = useMemo(() => {
    const dates = new Set<string>();
    if (report?.reportDate) dates.add(report.reportDate);
    for (const s of historySessions) {
      if (s.status === "COMPLETED" && s.reportDate && s.flexUploadBatchId) {
        dates.add(s.reportDate);
      }
    }
    return Array.from(dates);
  }, [report?.reportDate, historySessions]);

  // Phase 5: kpiBaseRows/date-scope/productivity memos moved to
  // features/dashboard/hooks/useProductivityAnalytics. (The tn/eodBod/productivity
  // auto-select useEffect blocks remain below in page.tsx and read these values.)
  const {
    kpiBaseRows,
    regionDateMetadata,
    tnFilteredRows,
    tnDateLabel,
    eodBodFilteredRows,
    eodBodDateLabel,
    engineerProductivityMetrics,
    productivityDateLabel,
    productivityRangeBounds,
    productivityBillCycles,
  } = useProductivityAnalytics({
    report,
    selectedRegion,
    selectedWoOtcCode,
    tnFilterType,
    selectedTnValue,
    eodBodFilterType,
    selectedEodBodValue,
    productivityFilterType,
    selectedProductivityValue,
    productivityFromDate,
    productivityToDate,
    productivityDayReport,
    historyReportDates,
    eodState: productivityEodState,
    productivityRangeRegions,
  });

  // Fetch the productivity range whenever the view spans more than one day.
  // The bounds come from the hook that renders them, so what is fetched and what
  // is shown can never be two different periods. Cached per range for the rest of
  // this browser session; a failure clears the table and says why rather than
  // leaving the previous range's numbers under the new label.
  useEffect(() => {
    if (!session || !productivityRangeBounds) {
      setProductivityRangeRegions(null);
      setProductivityRangeLoading(false);
      setProductivityRangeError(null);
      return;
    }

    const { from, to } = productivityRangeBounds;
    const key = `${from}|${to}`;
    const cached = productivityRangeCacheRef.current.get(key);
    if (cached) {
      setProductivityRangeRegions(cached);
      setProductivityRangeLoading(false);
      setProductivityRangeError(null);
      return;
    }

    let cancelled = false;
    setProductivityRangeRegions(null);
    setProductivityRangeLoading(true);
    setProductivityRangeError(null);

    const load = isSpecialAccess
      ? getSpecialAccessProductivityRange(session.token, from, to)
      : getProductivityRange(session.token, from, to);

    load
      .then((range) => {
        productivityRangeCacheRef.current.set(key, range.regions);
        if (!cancelled) setProductivityRangeRegions(range.regions);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setProductivityRangeError(
          error instanceof Error ? error.message : "Could not load this date range",
        );
      })
      .finally(() => {
        if (!cancelled) setProductivityRangeLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session, isSpecialAccess, productivityRangeBounds]);

  /**
   * The rows behind a range's counts, fetched on demand.
   *
   * Deliberately NOT part of the effect above. That one runs on every range
   * change to draw the table, and the detail is ~2400 rows the table never
   * needs; loading it eagerly would make every date-range change pay for an
   * export nobody asked for. Cached per range like the counts are, so exporting
   * and then drilling in does not fetch twice.
   */
  const fetchProductivityRangeCallDays = useCallback(async () => {
    if (!session || !productivityRangeBounds) return null;
    const { from, to } = productivityRangeBounds;
    const key = `${from}|${to}`;

    const cached = productivityRangeDetailCacheRef.current.get(key);
    if (cached) return cached;

    const range = isSpecialAccess
      ? await getSpecialAccessProductivityRange(session.token, from, to, {
          detail: true,
        })
      : await getProductivityRange(session.token, from, to, { detail: true });

    const detail = {
      callDays: range.callDays ?? [],
      // The distinct-call figure is the server's, not a second count derived
      // here — the drill-down header and the export cover must quote one number.
      uniqueCallCount: range.uniqueCallCount ?? 0,
    };
    productivityRangeDetailCacheRef.current.set(key, detail);
    return detail;
  }, [session, isSpecialAccess, productivityRangeBounds]);

  useEffect(() => {
    if (tnFilterType === "Specific Date") {
      if (!selectedTnValue || !regionDateMetadata.datesList.includes(selectedTnValue)) {
        setSelectedTnValue(regionDateMetadata.datesList[0] || "");
      }
    } else if (tnFilterType === "Specific Month") {
      if (!selectedTnValue || !regionDateMetadata.monthsList.includes(selectedTnValue)) {
        setSelectedTnValue(regionDateMetadata.monthsList[0] || "");
      }
    } else {
      setSelectedTnValue("");
    }
  }, [tnFilterType, regionDateMetadata.datesList, regionDateMetadata.monthsList, selectedTnValue]);


  useEffect(() => {
    if (eodBodFilterType === "Specific Date") {
      if (!selectedEodBodValue || !regionDateMetadata.datesList.includes(selectedEodBodValue)) {
        setSelectedEodBodValue(regionDateMetadata.datesList[0] || "");
      }
    } else if (eodBodFilterType === "Specific Month") {
      if (!selectedEodBodValue || !regionDateMetadata.monthsList.includes(selectedEodBodValue)) {
        setSelectedEodBodValue(regionDateMetadata.monthsList[0] || "");
      }
    } else {
      setSelectedEodBodValue("");
    }
  }, [eodBodFilterType, regionDateMetadata.datesList, regionDateMetadata.monthsList, selectedEodBodValue]);


  const getParsedDateForExcel = (filterType: string, selectedValue: string) => {
    if (filterType === "Today") {
      return report?.reportDate || todayIsoDate();
    }
    if (filterType === "Specific Date" && selectedValue) {
      const parts = selectedValue.split("-");
      if (parts.length === 3) {
        return `${parts[2]}-${parts[1]}-${parts[0]}`;
      }
    }
    return selectedValue || "All Dates";
  };

  const getDayOfWeek = (dateStr: string): string => {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return "";
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return days[date.getDay()] ?? "";
  };

  // Column-filter hook: operates on rows already filtered by region/WO OTC
  const colFilters = useColumnFilters(regionFilteredRows);

  // Reset column filters when the report DATE changes. Deliberately not the
  // report id: the auto-sync worker mints a new report every ~15 minutes and the
  // poll below silently switches onto it, so keying this on the id wiped the
  // user's filters mid-shift — and, because the poll defers while an edit is
  // open, it landed right after a save and looked like the edit had done it.
  const loadedReportDate = report?.reportDate;
  useEffect(() => {
    colFilters.resetAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedReportDate]);

  // Phase 5: export/visible-row memos moved to features/dashboard/hooks/useExportRows
  // (called after colFilters, which stays in page.tsx).
  const {
    columnFilteredRows,
    filteredRows,
    selectedRecords,
    batchIds,
  } = useExportRows({
    colFilters,
    regionFilteredRows,
    searchScopeRows,
    recordsSearchQuery,
    wipAgingSort,
    closedRows,
    selectedRegion,
    selectedWoOtcCode,
    preview,
    selectedPreviewCategory,
    upload,
  });

  const pivotFilteredRows = useMemo(() => {
    let rows = pivotBaseRows;
    if (selectedPivotSegments !== null) {
      const segmentSet = new Set(selectedPivotSegments);
      rows = rows.filter((row) => segmentSet.has(String(row.output["Segment"] ?? "").trim()));
    }
    if (pivotActiveStatus !== null) {
      rows = rows.filter((row) => String(row.output["RTPL status"] ?? "").trim() === pivotActiveStatus);
    }
    if (pivotActiveWipAging !== null) {
      rows = rows.filter((row) => String(row.output["WIP aging"] ?? "").trim() === pivotActiveWipAging);
    }
    if (recordsSearchQuery) {
      const query = recordsSearchQuery.toLowerCase().trim();
      rows = rows.filter((row) =>
        Object.values(row.output).some((val) =>
          String(val ?? "").toLowerCase().includes(query)
        )
      );
    }
    return rows;
  }, [
    pivotBaseRows,
    selectedPivotSegments,
    pivotActiveStatus,
    pivotActiveWipAging,
    recordsSearchQuery,
  ]);

  const pivotFilteredRowsWithColFilters = useMemo(() => {
    const rows = colFilters.filteredRows(pivotFilteredRows);
    return sortRowsByWipAging(rows, wipAgingSort);
  }, [pivotFilteredRows, colFilters, wipAgingSort]);

  // View-only set of columns currently rendered in the records table. Driven by
  // hiddenColumns; the underlying data/exports are untouched.
  // Base column set/order = the user's saved layout (if any), else the full
  // default. The layout may include raw Excel headers (not just the standard
  // report columns). The session "Columns" toggle (hiddenColumns) hides on top.
  // Distance exists only for a region whose branch office has coordinates —
  // today Chennai alone. Elsewhere every cell is blank, so the column is dropped
  // entirely rather than shown empty. Driven by the report's own data, so the day
  // another region's office is seeded the column appears with no code change.
  // See lib/distanceColumn.ts.
  const reportHasDistance = useMemo(
    () => reportHasDistanceValues(report?.rows),
    [report],
  );

  // What this report can offer at all. The grid and the Columns picker must read
  // the SAME list, or the picker offers a tick-box for a column that can never
  // appear.
  const availableColumns = useMemo<string[]>(
    () =>
      isAcerRecords
        ? [...ACER_RECORD_COLUMNS]
        : withDistanceAvailability([...DAILY_CALL_PLAN_COLUMNS], reportHasDistance),
    [reportHasDistance, isAcerRecords],
  );

  const visibleColumns = useMemo<string[]>(() => {
    // The Acer tab has its own fixed set: the saved layout is an HP layout.
    if (isAcerRecords) {
      return ACER_RECORD_COLUMNS.filter((c) => !hiddenColumns.has(c));
    }
    const base: string[] =
      recordLayout && recordLayout.length > 0
        ? recordLayout
        : [...DAILY_CALL_PLAN_COLUMNS];
    // Availability is applied to a saved layout too: a layout saved in Chennai
    // carries "Distance" and would otherwise drag it into a Salem report.
    return withDistanceAvailability(base, reportHasDistance).filter(
      (c) => !hiddenColumns.has(c),
    );
  }, [recordLayout, hiddenColumns, reportHasDistance, isAcerRecords]);

  // A column is "standard" if it is one of the report's mapped columns; anything
  // else is a raw Excel header rendered read-only from the row's raw Flex data.
  const STANDARD_COLUMN_SET = useMemo(
    () => new Set<string>(DAILY_CALL_PLAN_COLUMNS as readonly string[]),
    [],
  );

  // Keep the top proxy scrollbar's spacer width matched to the inner <table>'s
  // real content width so the proxy thumb and the table scroll in lock-step.
  // We measure the actual <table> element (its scrollWidth — the full content
  // extent regardless of the wrapper's clipping) after layout, recomputing on:
  // mount (via rAF, so the first paint has settled), visible-row changes,
  // column-visibility changes, summary collapse, and any resize of the table or
  // window. The proxy only renders in records mode, so this is a no-op elsewhere.
  useEffect(() => {
    const tableWrap = recordsTableWrapRef.current;
    const spacer = recordsScrollTopSpacerRef.current;
    if (!tableWrap || !spacer) {
      return;
    }

    let rafId = 0;

    function updateWidth() {
      const wrap = recordsTableWrapRef.current;
      const inner = recordsScrollTopSpacerRef.current;
      if (!wrap || !inner) {
        return;
      }
      // Prefer the inner <table>'s own scrollWidth (true content width); fall
      // back to the wrapper's scrollWidth if the table isn't mounted yet.
      const table = wrap.querySelector("table");
      const contentWidth = table
        ? Math.max(table.scrollWidth, table.offsetWidth)
        : wrap.scrollWidth;
      const nextWidth = `${contentWidth}px`;
      if (inner.style.width !== nextWidth) {
        inner.style.width = nextWidth;
      }
    }

    // Measure after the browser has laid out the current frame.
    function scheduleUpdate() {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateWidth);
    }

    scheduleUpdate();

    const innerTable = tableWrap.querySelector("table");
    const resizeObserver = new ResizeObserver(() => scheduleUpdate());
    resizeObserver.observe(tableWrap);
    if (innerTable) {
      resizeObserver.observe(innerTable);
    }
    window.addEventListener("resize", scheduleUpdate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [workspaceView, filteredRows, hiddenColumns]);

  // Phase 5: KPI-metric memos moved to features/dashboard/hooks/useKpiMetrics.
  const {
    activeRegionName,
    regionKpiMetrics,
    chennaiKpiMetrics,
    incompleteCellCount,
  } = useKpiMetrics({
    report,
    selectedRegion,
    tnFilteredRows,
    tnViewMode,
    eodBodFilteredRows,
    eodBodViewMode,
  });


  useEffect(() => {
    if (productivityFilterType === "Specific Date") {
      if (!selectedProductivityValue || !engineerProductivityMetrics.datesList.includes(selectedProductivityValue)) {
        // Default to the latest ("till date") available date, not the oldest.
        const dates = engineerProductivityMetrics.datesList;
        setSelectedProductivityValue(dates[dates.length - 1] || "");
      }
    } else if (productivityFilterType === "Specific Month") {
      if (!selectedProductivityValue || !engineerProductivityMetrics.monthsList.includes(selectedProductivityValue)) {
        setSelectedProductivityValue(engineerProductivityMetrics.monthsList[0] || "");
      }
    } else if (productivityFilterType === "Bill Cycle") {
      // Default to the cycle we are currently in — billCycles is newest first,
      // and "this cycle so far" is what the page is opened to check.
      const keys = productivityBillCycles.map((cycle) => cycle.key);
      if (!selectedProductivityValue || !keys.includes(selectedProductivityValue)) {
        setSelectedProductivityValue(keys[0] || "");
      }
    } else {
      setSelectedProductivityValue("");
    }
  }, [productivityFilterType, engineerProductivityMetrics.datesList, engineerProductivityMetrics.monthsList, productivityBillCycles, selectedProductivityValue]);

  // Day-by-day productivity: "Specific Date" reads that DAY's report. The
  // current report covers its own day; a past day is served by fetching the
  // day's final report (its latest completed session) in the background,
  // cached per date for the rest of this browser session.
  useEffect(() => {
    if (
      !session ||
      productivityFilterType !== "Specific Date" ||
      !selectedProductivityValue
    ) {
      setProductivityDayReport(null);
      setProductivityDayLoading(false);
      return;
    }

    const parts = selectedProductivityValue.split("-");
    const iso =
      parts.length === 3 && parts[2]?.length === 4
        ? `${parts[2]}-${parts[1]}-${parts[0]}`
        : selectedProductivityValue;

    if (report?.reportDate === iso) {
      setProductivityDayReport(null);
      setProductivityDayLoading(false);
      return;
    }

    const cached = productivityDayReportCacheRef.current.get(iso);
    if (cached) {
      setProductivityDayReport(cached);
      setProductivityDayLoading(false);
      return;
    }

    // Special access takes the scoped route: it has no history sessions to pick a
    // batch from and cannot call /reports/daily-call-plan/generate (both user-only),
    // which is why past-day productivity used to be permanently blank for it. The
    // scoped endpoint serves the day's report already filtered to the grant.
    if (isSpecialAccess) {
      let cancelledScoped = false;
      setProductivityDayReport(null);
      setProductivityDayLoading(true);
      fetchSpecialAccessReport(session.token, iso)
        .then((scoped) => {
          if (!scoped.report) return;
          productivityDayReportCacheRef.current.set(iso, scoped.report);
          if (!cancelledScoped) setProductivityDayReport(scoped.report);
        })
        .catch(() => {
          // Leave the day blank; the date label still says which day was asked for.
        })
        .finally(() => {
          if (!cancelledScoped) setProductivityDayLoading(false);
        });
      return () => {
        cancelledScoped = true;
      };
    }

    // The day's FINAL report = its most recent completed session.
    const daySession = historySessions
      .filter((s) => s.status === "COMPLETED" && s.reportDate === iso && s.flexUploadBatchId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
    if (!daySession?.flexUploadBatchId) {
      setProductivityDayReport(null);
      setProductivityDayLoading(false);
      return;
    }

    const effectiveRegionId =
      session.user.role === "REGION_ADMIN"
        ? session.user.regionId ?? ""
        : daySession.regionId || regionId;

    let cancelled = false;
    setProductivityDayReport(null);
    setProductivityDayLoading(true);
    generateReport({
      token: session.token,
      regionId: effectiveRegionId,
      reportDate: iso,
      flexUploadBatchId: daySession.flexUploadBatchId,
      ...(daySession.renderwaysUploadBatchId
        ? { renderwaysUploadBatchId: daySession.renderwaysUploadBatchId }
        : {}),
      ...(daySession.callPlanUploadBatchId
        ? { callPlanUploadBatchId: daySession.callPlanUploadBatchId }
        : {}),
    })
      .then((dayReport) => {
        productivityDayReportCacheRef.current.set(iso, dayReport);
        if (!cancelled) setProductivityDayReport(dayReport);
      })
      .catch(() => {
        // Leave the table empty for the day; the date label still shows which
        // day was requested.
      })
      .finally(() => {
        if (!cancelled) setProductivityDayLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, isSpecialAccess, productivityFilterType, selectedProductivityValue, report?.reportDate, historySessions, regionId]);

  // Day-by-day RTPL / BOD & EOD: when the Activity date differs from the current
  // report's day, fetch that day's final report (its latest completed session) in
  // the background, cached per date for the session. When the date IS the current
  // report's day, use the loaded report directly.
  useEffect(() => {
    if (!session || !rtplAnalyticsDate) {
      setRtplDayReport(null);
      setRtplDayLoading(false);
      return;
    }

    const iso = rtplAnalyticsDate; // already YYYY-MM-DD from the date input

    if (report?.reportDate === iso) {
      setRtplDayReport(null);
      setRtplDayLoading(false);
      return;
    }

    const cached = rtplDayReportCacheRef.current.get(iso);
    if (cached) {
      setRtplDayReport(cached);
      setRtplDayLoading(false);
      return;
    }

    // Scoped route for special access — same reason as the productivity effect
    // above: no history sessions to pick a batch from, and /generate is user-only.
    // This is what makes a past BOD/EOD day reachable for the flex-eod-bod grant.
    if (isSpecialAccess) {
      let cancelledScoped = false;
      setRtplDayReport(null);
      setRtplDayLoading(true);
      fetchSpecialAccessReport(session.token, iso)
        .then((scoped) => {
          if (!scoped.report) return;
          rtplDayReportCacheRef.current.set(iso, scoped.report);
          if (!cancelledScoped) setRtplDayReport(scoped.report);
        })
        .catch(() => {
          // Leave the view empty; the date badge still shows the request.
        })
        .finally(() => {
          if (!cancelledScoped) setRtplDayLoading(false);
        });
      return () => {
        cancelledScoped = true;
      };
    }

    const daySession = historySessions
      .filter((s) => s.status === "COMPLETED" && s.reportDate === iso && s.flexUploadBatchId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
    if (!daySession?.flexUploadBatchId) {
      setRtplDayReport(null);
      setRtplDayLoading(false);
      return;
    }

    const effectiveRegionId =
      session.user.role === "REGION_ADMIN"
        ? session.user.regionId ?? ""
        : daySession.regionId || regionId;

    let cancelled = false;
    setRtplDayReport(null);
    setRtplDayLoading(true);
    generateReport({
      token: session.token,
      regionId: effectiveRegionId,
      reportDate: iso,
      flexUploadBatchId: daySession.flexUploadBatchId,
      ...(daySession.renderwaysUploadBatchId
        ? { renderwaysUploadBatchId: daySession.renderwaysUploadBatchId }
        : {}),
      ...(daySession.callPlanUploadBatchId
        ? { callPlanUploadBatchId: daySession.callPlanUploadBatchId }
        : {}),
    })
      .then((dayReport) => {
        rtplDayReportCacheRef.current.set(iso, dayReport);
        if (!cancelled) setRtplDayReport(dayReport);
      })
      .catch(() => {
        // Leave the view empty for the day; the date badge still shows the request.
      })
      .finally(() => {
        if (!cancelled) setRtplDayLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, isSpecialAccess, rtplAnalyticsDate, report?.reportDate, historySessions, regionId]);

  // ---- Per-region Final-EOD day boundary (engineer productivity) ----
  // The day whose EOD state the productivity view needs: the selected past day
  // in "Specific Date" mode, otherwise the current report's day.
  const productivityEodDateIso = useMemo(() => {
    if (productivityFilterType === "Specific Date" && selectedProductivityValue) {
      const parts = selectedProductivityValue.split("-");
      return parts.length === 3 && parts[2]?.length === 4
        ? `${parts[2]}-${parts[1]}-${parts[0]}`
        : selectedProductivityValue;
    }
    return report?.reportDate ?? null;
  }, [productivityFilterType, selectedProductivityValue, report?.reportDate]);

  const refreshProductivityEodState = useCallback(async () => {
    if (!session || !productivityEodDateIso) {
      setProductivityEodState(null);
      return;
    }
    try {
      // Special access reads its own scoped endpoint (the role-guarded one 401s), so
      // the productivity view honours the Final-EOD freeze for its granted regions
      // instead of silently showing live numbers for a closed day.
      setProductivityEodState(
        isSpecialAccess
          ? await getSpecialAccessRegionEodState(session.token, productivityEodDateIso)
          : await getRegionEodState(session.token, productivityEodDateIso),
      );
    } catch {
      // No EOD state (e.g. endpoint unavailable): the view stays fully live.
      setProductivityEodState(null);
    }
  }, [session, productivityEodDateIso, isSpecialAccess]);

  useEffect(() => {
    void refreshProductivityEodState();
  }, [refreshProductivityEodState]);

  const handleCloseRegionEod = useCallback(
    async (eodRegionId: string, regionName: string) => {
      if (!session || !productivityEodDateIso) return;
      const confirmed = window.confirm(
        `Final EOD for ${regionName}?\n\nThis freezes the region's productivity for ${productivityEodDateIso}. Later assignments/edits count toward the next working day.`,
      );
      if (!confirmed) return;

      setEodBusyRegionId(eodRegionId);
      try {
        // The role-guarded close 401s for special access; its scoped equivalent
        // re-checks permission level, the productivity grant and the granted region
        // set server-side before freezing anything.
        if (isSpecialAccess) {
          await closeSpecialAccessRegionEod(
            session.token,
            eodRegionId,
            productivityEodDateIso,
          );
        } else {
          await closeRegionEod(session.token, eodRegionId, productivityEodDateIso);
        }
        await refreshProductivityEodState();
      } catch (error) {
        handleBackgroundError(error);
      } finally {
        setEodBusyRegionId(null);
      }
    },
    [session, productivityEodDateIso, refreshProductivityEodState, isSpecialAccess],
  );

  const handleReopenRegionEod = useCallback(
    async (eodRegionId: string, regionName: string) => {
      if (!session || !productivityEodDateIso) return;
      const confirmed = window.confirm(
        `Reopen the closed day for ${regionName}?\n\nThe frozen snapshot is discarded and the region goes live again for ${productivityEodDateIso}.`,
      );
      if (!confirmed) return;

      setEodBusyRegionId(eodRegionId);
      try {
        await reopenRegionEod(session.token, eodRegionId, productivityEodDateIso);
        await refreshProductivityEodState();
      } catch (error) {
        handleBackgroundError(error);
      } finally {
        setEodBusyRegionId(null);
      }
    },
    [session, productivityEodDateIso, refreshProductivityEodState],
  );

  // Chip/button model for the Records-page EOD bar. A REGION_ADMIN may
  // Final-EOD their own region only (the backend enforces this regardless);
  // reopen is SUPER_ADMIN only. A special-access credential may close any region it
  // was granted, provided its permission level is `edit` — the same right a
  // REGION_ADMIN has over its own region. Reopen stays SUPER_ADMIN-only for everyone.
  const productivityEodRegions = useMemo(() => {
    if (!session || !productivityEodState) {
      return [];
    }
    const isSuperAdminUser = session.user.role === "SUPER_ADMIN";
    const userRegionId = session.user.regionId ?? session.user.region_id;
    // The scoped endpoint already returns only granted regions, so every region
    // present here is one this credential may act on.
    const specialAccessMayClose =
      isSpecialAccess &&
      specialAccess?.permissionLevel === "edit" &&
      (specialAccess?.sections?.includes("productivity") ?? false);
    return productivityEodState.regions.map((region) => ({
      regionId: region.regionId,
      regionCode: region.regionCode,
      regionName: region.regionName,
      status: region.status,
      closedAt: region.closedAt,
      closedBy: region.closedBy,
      canClose:
        region.status === "OPEN" &&
        (isSpecialAccess
          ? specialAccessMayClose
          : isSuperAdminUser || userRegionId === region.regionId),
      canReopen: region.status === "CLOSED" && isSuperAdminUser,
    }));
  }, [session, productivityEodState, isSpecialAccess, specialAccess]);

  // A REGION_ADMIN sees only their own region's Final-EOD control (a compact
  // button in the records toolbar); the multi-region chip bar is SUPER_ADMIN's.
  const ownRegionEod = useMemo(() => {
    if (!session) {
      return null;
    }
    // A special-access credential granted exactly one region behaves like a
    // REGION_ADMIN: one compact button for its own region. Multi-region credentials
    // pick from the dropdown instead, like a SUPER_ADMIN.
    if (isSpecialAccess) {
      return productivityEodRegions.length === 1
        ? productivityEodRegions[0] ?? null
        : null;
    }
    if (session.user.role !== "REGION_ADMIN") {
      return null;
    }
    const userRegionId = session.user.regionId ?? session.user.region_id;
    return (
      productivityEodRegions.find((region) => region.regionId === userRegionId) ??
      null
    );
  }, [session, productivityEodRegions, isSpecialAccess]);

  // Regions a SUPER_ADMIN can still Final-EOD today — feeds the full-screen
  // toolbar's Final EOD dropdown (the same per-region close flow as the
  // RegionDayStatusBar chips; a REGION_ADMIN gets RegionEodQuickAction there).
  const closableEodRegions = useMemo(
    () =>
      productivityEodRegions.filter(
        (region) => region.status === "OPEN" && region.canClose,
      ),
    [productivityEodRegions],
  );





  // Phase 5: RTPL analytics memos moved to features/dashboard/hooks/useRtplAnalytics.
  // The report the RTPL / BOD & EOD view reads: the fetched past-day report when
  // the Activity date targets a day other than the current report, else the
  // current report. A past day whose report hasn't loaded (or doesn't exist)
  // must NOT fall back to today's rows — it shows nothing for that day instead.
  const rtplEffectiveReport =
    rtplDayReport?.reportDate === rtplAnalyticsDate ? rtplDayReport : report;
  const rtplActiveRows = useMemo(() => {
    if (!rtplEffectiveReport) return [];
    if (rtplAnalyticsDate && rtplEffectiveReport.reportDate !== rtplAnalyticsDate) {
      return [];
    }
    // HP's RTPL views count HP calls; on Records' Acer tab the same panel is the
    // Acer RTPL summary, fed Acer rows.
    const brand: RecordsBrand = isAcerRecords ? "ACER" : "HP";
    return rtplEffectiveReport.rows.filter(
      (row) => isRecordsPageVisibleRow(row) && rowBrand(row) === brand,
    );
  }, [rtplEffectiveReport, rtplAnalyticsDate, isAcerRecords]);
  // Status-change history for the RTPL time cards, same brand split.
  const brandRtplStatusChanges = useMemo(() => {
    const brand: RecordsBrand = isAcerRecords ? "ACER" : "HP";
    return rtplStatusChanges.filter(
      (change) => rowBrand({ output: { "Ticket ID": change.ticketId ?? "" } }) === brand,
    );
  }, [rtplStatusChanges, isAcerRecords]);

  const {
    rtplRowsForSelectedScope,
    rtplRowsForSelectedRegion,
    rtplCaseScopeOptions,
    rtplRegionOptions,
    rtplAnalyticsRows,
    flexStatusMetrics,
    visibleRtplStatusChanges,
    rtplTimeCards,
    selectedRtplTimeCard,
  } = useRtplAnalytics({
    activeRows: rtplActiveRows,
    selectedRtplCaseScope,
    selectedRtplRegion,
    activeRegionBreakdown,
    report: rtplEffectiveReport,
    rtplStatusChanges: brandRtplStatusChanges,
    selectedRtplTimeCardId,
    bodFixedTime,
  });

  const selectedRtplModalDetails = selectedRtplTimeCard
    ? selectedRtplModalStatus
      ? selectedRtplTimeCard.details.filter((detail) => {
        const detailStatus =
          detail.type === "carry-forward" ? detail.status : formatRtplStatusValue(detail.toStatus);
        return detailStatus.trim().toLowerCase() === selectedRtplModalStatus.trim().toLowerCase();
      })
      : selectedRtplTimeCard.details
    : [];
  const visibleRtplTimeDetails = selectedRtplModalDetails.slice(0, RTPL_MODAL_DETAIL_LIMIT);
  const hiddenRtplTimeDetailCount = selectedRtplTimeCard
    ? Math.max(selectedRtplModalDetails.length - visibleRtplTimeDetails.length, 0)
    : 0;

  function openRtplCheckpointModal(
    cardId: RtplTimeCardId,
    status: string | null = null,
  ): void {
    setSelectedRtplTimeCardId(cardId);
    setSelectedRtplModalStatus(status);
    setIsRtplTimeModalOpen(true);
  }

  // Fix BOD to current IST time and freeze a snapshot of every visible ticket's RTPL status.
  // After this, BOD counts are permanently locked to this snapshot for the session.
  // EOD continues to reflect the live current status as edits happen throughout the day.
  function handleFixBod(): void {
    const now = new Date().toISOString();
    setBodFixedTime(now);
    try {
      window.sessionStorage.setItem("opencall.bodFixedTime", now);
      if (report?.reportId) {
        window.sessionStorage.setItem("opencall.bodFixedReportId", String(report.reportId));
      }
      if (rtplAnalyticsDate) {
        window.sessionStorage.setItem("opencall.bodFixedDate", rtplAnalyticsDate);
      }
    } catch { /* non-fatal */ }

    // Capture the current RTPL status of every analytics row as the frozen BOD baseline.
    // The panel shows one brand at a time (HP, or Acer on Records' Acer tab), so
    // only that brand's baseline is replaced; the other brand's stays as it was.
    const brandOnScreen: RecordsBrand = isAcerRecords ? "ACER" : "HP";
    const snapshot: Record<string, string> = {};
    for (const [ticketId, status] of Object.entries(bodSnapshot ?? {})) {
      if (rowBrand({ output: { "Ticket ID": ticketId } }) !== brandOnScreen) {
        snapshot[ticketId] = status;
      }
    }
    for (const row of rtplAnalyticsRows) {
      const ticketId = String(row.output["Ticket ID"] ?? "").trim();
      const status = String(row.output["RTPL status"] ?? "").trim();
      if (ticketId) {
        snapshot[ticketId] = status;
      }
    }
    setBodSnapshot(snapshot);
    try { window.sessionStorage.setItem("opencall.bodSnapshot", JSON.stringify(snapshot)); } catch { /* non-fatal */ }
  }

  // Download the status breakdown as a sheet, scoped to one view: BOD only,
  // EOD only, or the combined BOD & EOD (the original download).
  async function handleDownloadBodEod(
    card: { label: string; cardBod: number; cardEod: number; breakdown: Array<{ status: string; bodCount: number; eodCount: number }> },
    mode: "bod" | "eod" | "both" = "both",
  ): Promise<void> {
    const XLSXStyle = await import("xlsx-js-style");
    const dateStr = rtplAnalyticsDate || todayIsoDate();
    const cardLabel = card.label.replace(/[^a-zA-Z0-9 _-]/g, "").trim();

    const showBod = mode !== "eod";
    const showEod = mode !== "bod";
    const viewTitle = mode === "both" ? "BOD & EOD" : mode.toUpperCase();

    const countCols = (entry: { bodCount: number; eodCount: number }): number[] => [
      ...(showBod ? [entry.bodCount] : []),
      ...(showEod ? [entry.eodCount] : []),
    ];

    // A single-column sheet only lists statuses with a count in THAT column; the
    // combined sheet keeps every row so BOD and EOD stay comparable side by side.
    const visibleBreakdown =
      mode === "both"
        ? card.breakdown
        : card.breakdown.filter((entry) => (mode === "bod" ? entry.bodCount : entry.eodCount) > 0);

    const aoa: (string | number)[][] = [
      [`Status Summary (${viewTitle}) — ${cardLabel} — ${dateStr}`],
      ["S.No", "Status", ...(showBod ? ["BOD Count"] : []), ...(showEod ? ["EOD Count"] : [])],
      ...visibleBreakdown.map((entry, idx) => [idx + 1, entry.status, ...countCols(entry)]),
      ["Total", "", ...countCols({ bodCount: card.cardBod, eodCount: card.cardEod })],
    ];

    const wb = XLSXStyle.utils.book_new();
    const sheet = XLSXStyle.utils.aoa_to_sheet(aoa);
    const lastCol = aoa[1]!.length - 1;
    sheet["!cols"] = [{ wch: 8 }, { wch: 35 }, ...Array.from({ length: lastCol - 1 }, () => ({ wch: 12 }))];
    // Merge the title across every column of this view.
    sheet["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } }];

    // ---- Cell styling to match the report template ----
    const thinBorder = { style: "thin", color: { rgb: "000000" } };
    const allBorders = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };
    const center = { horizontal: "center", vertical: "center" };

    const lastRow = aoa.length - 1; // Total row index
    for (let r = 0; r <= lastRow; r++) {
      for (let c = 0; c <= lastCol; c++) {
        const addr = XLSXStyle.utils.encode_cell({ r, c });
        const cell = sheet[addr] ?? (sheet[addr] = { t: "s", v: "" });
        if (r === 0) {
          // Blue title row.
          cell.s = {
            fill: { patternType: "solid", fgColor: { rgb: "00B0F0" } },
            font: { bold: true, sz: 12, color: { rgb: "000000" } },
            alignment: center,
            border: allBorders,
          };
        } else if (r === 1) {
          // Yellow header row.
          cell.s = {
            fill: { patternType: "solid", fgColor: { rgb: "FFFF00" } },
            font: { bold: true, color: { rgb: "000000" } },
            alignment: center,
            border: allBorders,
          };
        } else {
          // Data rows + Total row: bordered; center numeric columns; bold the Total row.
          cell.s = {
            font: { bold: r === lastRow, color: { rgb: "000000" } },
            alignment: c === 1 ? { vertical: "center" } : center,
            border: allBorders,
          };
        }
      }
    }

    XLSXStyle.utils.book_append_sheet(wb, sheet, viewTitle.replace(/[\\/?*[\]]/g, ""));
    const fileTag = mode === "both" ? "BOD_EOD" : mode.toUpperCase();
    XLSXStyle.writeFile(wb, `RTPL_${fileTag}_${cardLabel.replace(/\s+/g, "_")}_${dateStr}.xlsx`);
  }
  // (Removed) The 6PM IST BOD/EOD auto-download: it fired on every evening
  // page-open/reload (condition was hour >= 18), dropping surprise files. The
  // BOD & EOD Excel now downloads only when a user clicks "Download BOD & EOD".


  async function refreshHealth() {
    const [database, runtime] = await Promise.allSettled([
      getDatabaseHealth(),
      getRuntimeHealth(),
    ]);

    if (database.status === "fulfilled") {
      setDbHealth(database.value);
    }

    if (runtime.status === "fulfilled") {
      setRuntimeHealth(runtime.value);
    }
  }

  useEffect(() => {
    const token = window.localStorage.getItem("opencall.token");
    const user = window.localStorage.getItem("opencall.user");

    if (token && user) {
      try {
        const parsedUser = JSON.parse(user) as LoginResponse["user"];
        setSession({
          token,
          user: parsedUser,
        });
        // Same as handleLogin: without this a REGION_ADMIN who refreshes the page
        // uploads/generates with an empty regionId and the history auto-switch
        // stops matching their sessions.
        setRegionId(parsedUser.regionId ?? "");
      } catch {
        window.localStorage.removeItem("opencall.token");
        window.localStorage.removeItem("opencall.user");
      }
    }

    setIsSessionLoaded(true);
    void refreshHealth();
  }, []);

  // Wall-clock of the last local report mutation (a row saved or deleted). The
  // special-access scoped endpoint runs a FULL server-side regeneration, so its
  // response reflects the database as it was when the request STARTED —
  // applying a response that left before the save committed silently reverts
  // that save, which is exactly the bug the regular-user "Background upload
  // watcher" below documents (and avoids by never re-fetching at all). Any
  // refresh whose request predates this stamp is dropped.
  const reportMutatedAtRef = useRef(0);
  // Monotonic request counter, so a slow response can never overwrite a newer
  // one that already landed.
  const specialAccessReloadSeqRef = useRef(0);
  const specialAccessAppliedSeqRef = useRef(0);

  // Special-access logins load their report from a dedicated, server-filtered endpoint
  // (region set + warranty/trade applied server-side). No-ops for regular users.
  // Hoisted out of the effect below so the manual refresh paths can reuse it: a
  // special-access credential has no report history to restore from, so refetching
  // this scoped report is its only "refresh".
  // The day a special-access login is viewing. "" = latest (live, auto-refreshing);
  // a YYYY-MM-DD pins the workspace to a past day and suspends the poll, so a
  // background refresh can never yank them back to today mid-correction.
  const [specialAccessDate, setSpecialAccessDate] = useState<string>("");
  const [specialAccessDates, setSpecialAccessDates] = useState<string[]>([]);
  const specialAccessDateRef = useRef(specialAccessDate);
  specialAccessDateRef.current = specialAccessDate;

  const reloadSpecialAccessReport = useCallback(
    async (options?: { force?: boolean }) => {
      if (!isSpecialAccess || !session) return;

      // Never interrupt an in-progress edit / save / busy operation: this
      // replaces the whole report object, which swaps out the row the open
      // editor is bound to. Same guard the regular-user poll applies. A manual
      // refresh (the Refresh button) passes force.
      if (
        !options?.force &&
        (editingSerialNoRef.current !== null ||
          savingSerialNoRef.current !== null ||
          isBusyRef.current)
      ) {
        return;
      }

      const seq = ++specialAccessReloadSeqRef.current;
      const startedAt = Date.now();

      try {
        const res = await fetchSpecialAccessReport(
          session.token,
          specialAccessDateRef.current || undefined,
        );

        // Out-of-order response, or one computed before a save this session
        // made — applying either reverts the grid to a state the user has
        // already moved past. See reportRefresh.ts for the exact rules.
        if (
          !shouldApplyReportRefresh({
            seq,
            appliedSeq: specialAccessAppliedSeqRef.current,
            startedAt,
            mutatedAt: reportMutatedAtRef.current,
          })
        ) {
          return;
        }

        specialAccessAppliedSeqRef.current = seq;
        setReport(res.report);
      } catch (error) {
        console.error("Failed to load special-access report", error);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isSpecialAccess, session?.token],
  );

  useEffect(() => {
    if (!isSpecialAccess || !session) return;

    // Always load the chosen day once. The 60s auto-refresh runs only for the
    // LIVE view: on a past day there is nothing new to poll for, and refreshing
    // would fight a correction the user is making to a closed day.
    void reloadSpecialAccessReport({ force: true });
    if (specialAccessDate) return;

    const timer = setInterval(() => void reloadSpecialAccessReport(), 60000);
    return () => {
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSpecialAccess, session?.token, specialAccessDate, reloadSpecialAccessReport]);

  // The days this credential may open. /report-history is user-only, so without
  // this its history was permanently empty and yesterday was unreachable.
  useEffect(() => {
    if (!isSpecialAccess || !session) {
      setSpecialAccessDates([]);
      return;
    }
    let cancelled = false;
    fetchSpecialAccessReportDates(session.token)
      .then((dates) => {
        if (!cancelled) setSpecialAccessDates(dates);
      })
      .catch(() => {
        // Picker stays on "Latest"; the live view is unaffected.
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSpecialAccess, session?.token]);

  // Region names behind a special-access session, for the header pill. `specialAccess
  // .regions` holds region UUIDs, which are meaningless on screen; the scoped report's
  // regionBreakdown is already server-filtered to exactly the granted regions and
  // carries their display names, so derive them from there.
  const specialAccessRegionNames = useMemo<readonly string[]>(() => {
    if (!isSpecialAccess) return [];
    const names = new Set<string>();
    for (const entry of report?.regionBreakdown ?? []) {
      const name = entry.regionName?.trim();
      if (name) names.add(name);
    }
    return [...names].sort();
  }, [isSpecialAccess, report?.regionBreakdown]);

  // Keep a special-access user on a section they are actually allowed to see.
  useEffect(() => {
    if (!isSpecialAccess) return;
    const allowed = specialAccess?.sections ?? [];
    if (allowed.length > 0 && !allowed.includes(workspaceView)) {
      setWorkspaceView(allowed[0] as typeof workspaceView);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSpecialAccess, specialAccess, workspaceView]);

  // Same guard for a REGION_ADMIN scoped to a subset of sections: if their current
  // (or restored) view is one they can no longer see, drop them to their first
  // allowed section. Only ever fires for a restricted REGION_ADMIN — an unrestricted
  // user (userSections === null) and SUPER_ADMIN are untouched. Admin-embedded views
  // (add-engineers, rtpl-statuses) are role-based, not section-gated, so they're kept.
  useEffect(() => {
    if (isSpecialAccess || userSections === null) return;
    const roleViews = ["admin-engineers", "admin-rtpl-statuses"];
    if (roleViews.includes(workspaceView)) return;
    if (!userSections.includes(workspaceView)) {
      setWorkspaceView((userSections[0] ?? "overview") as typeof workspaceView);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSpecialAccess, userSections, workspaceView]);

  function handleSessionExpired() {
    handleLogout();
    setMessage("Session expired, please login again.");
  }

  function isCurrentSessionAuthError(error: unknown): boolean {
    // Special-access sessions legitimately call user-only endpoints that 401; those
    // must never force a logout. Their scoped endpoints surface real auth failures.
    if (isSpecialAccess) return false;
    return Boolean(session) && isApiAuthError(error);
  }

  function handleBackgroundError(error: unknown) {
    if (isCurrentSessionAuthError(error)) {
      handleSessionExpired();
      return;
    }

    setMessage(error instanceof Error ? error.message : "Operation failed");
  }

  useEffect(() => {
    // Follows the RTPL view's effective report so a past Activity date reads that
    // day's status changes, not the current report's.
    const rtplReportId = rtplEffectiveReport?.reportId;
    if (!session || !rtplReportId) {
      setRtplStatusChanges([]);
      return;
    }

    let cancelled = false;

    // GET /report-rows/rtpl-status-changes is role-guarded to SUPER_ADMIN /
    // REGION_ADMIN, so it 401s for a special-access credential — which is why this
    // feed used to be hard-coded empty and every granted RTPL section looked
    // broken. It now has a scoped mirror, filtered to the credential's ASP codes.
    const loadChanges = isSpecialAccess
      ? getSpecialAccessRtplStatusChanges({
          token: session.token,
          reportId: rtplReportId,
          changeDate: rtplAnalyticsDate,
          limit: RTPL_STATUS_CHANGE_LIMIT,
        })
      : getRtplStatusChanges({
          token: session.token,
          reportId: rtplReportId,
          changeDate: rtplAnalyticsDate,
          limit: RTPL_STATUS_CHANGE_LIMIT,
        });

    loadChanges
      .then((changes) => {
        if (!cancelled) {
          setRtplStatusChanges(changes);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          handleBackgroundError(error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [rtplEffectiveReport?.reportId, rtplAnalyticsDate, session, isSpecialAccess]);

  async function refreshHistory() {
    if (!session) return;

    // /report-history is user-only, so it 401s for a special-access credential and
    // the error surfaced as a failure banner. They have no history panel — reloading
    // the scoped report is the equivalent refresh. Forced: an explicit refresh is
    // the user asking for server truth, so it bypasses the poll's edit/save guard.
    if (isSpecialAccess) {
      await reloadSpecialAccessReport({ force: true });
      return;
    }

    try {
      setHistorySessions(await getReportHistory(session.token));
    } catch (error) {
      handleBackgroundError(error);
    }
  }

  async function handleRefreshWorkspace() {
    await runAction(async () => {
      await refreshHealth();

      if (!session) {
        return;
      }

      // Special access cannot read /report-history (user-only). Its scoped endpoint
      // always serves the latest completed report, so refetching that IS the refresh.
      // Forced: this runs inside runAction, which is exactly the "busy" state the
      // background poll skips, and the user explicitly asked for server truth.
      if (isSpecialAccess) {
        await reloadSpecialAccessReport({ force: true });
        setMessage("Workspace refreshed with latest report data.");
        return;
      }

      const sessions = await getReportHistory(session.token);
      setHistorySessions(sessions);

      const sessionToRefresh = getLatestCompletedReportSession(sessions);

      if (!sessionToRefresh) {
        setMessage("Health refreshed. No completed report is available to reload.");
        return;
      }

      await restoreHistorySession(sessionToRefresh, {
        closeHistoryPanel: false,
        successMessage: "Workspace refreshed with latest report data.",
      });
    });
  }

  // Re-reads the admin-managed status vocabulary. Hoisted out of the effect
  // below so the first load and the refresh timer make the same scoped /
  // unscoped choice.
  const refreshRtplStatusGroups = useCallback(() => {
    if (!session) return;
    (isSpecialAccess
      ? getSpecialAccessRtplStatusesDropdown(session.token)
      : getRtplStatusesDropdown(session.token))
      .then((res) => {
        applyStatusBuckets(res);
        const next = buildStatusGroups(res.statuses);
        // Swap the array only when the vocabulary actually changed, so a poll
        // that finds nothing new never re-renders an open picker.
        setRtplStatusGroups((current) =>
          JSON.stringify(current) === JSON.stringify(next) ? current : next,
        );
      })
      .catch(handleBackgroundError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, isSpecialAccess]);

  // The status list is curated in the Admin Console while people are signed in.
  // It used to be fetched once per session and never again, so disabling a
  // status reached nobody already logged in until they logged out and back in —
  // with a 12h sliding session that is potentially a whole shift of picking
  // statuses that had been retired. Re-read it on a slow timer instead.
  useEffect(() => {
    if (!session) return;
    const timer = setInterval(refreshRtplStatusGroups, RTPL_STATUS_REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, refreshRtplStatusGroups]);

  useEffect(() => {
    if (session) {
      // /report-history is user-only. A special-access credential is not a `users`
      // row, so this 401s for them — and because their auth errors deliberately do
      // NOT force a logout, the rejection fell through to a failure banner on every
      // login. They restore nothing from history (their report comes from the scoped
      // endpoint), so don't fire a call that can only fail.
      if (!isSpecialAccess) {
        const isInitialLoad = !hasAutoRestoredHistoryRef.current && !report && !upload;
        if (isInitialLoad) setIsLoadingInitialHistory(true);
        getReportHistory(session.token).then((sessions) => {
          setHistorySessions(sessions);

          if (!hasAutoRestoredHistoryRef.current && !report && !upload) {
            hasAutoRestoredHistoryRef.current = true;
            const sessionToRestore = getLatestCompletedReportSession(sessions);

            if (sessionToRestore) {
              void handleHistoryOpen(sessionToRestore);
            }
          }
        }).catch(handleBackgroundError)
          .finally(() => {
            if (isInitialLoad) setIsLoadingInitialHistory(false);
          });
      }
      // A special-access credential is not a row in `users`, so it can never satisfy the
      // role guard on the admin dropdown endpoints — those calls 401 and left the Work
      // Order Details & Entry modal with an EMPTY Engineer picker and the hard-coded RTPL
      // status list instead of the admin-managed one. Use its own scoped equivalents so
      // the entry form fills exactly like a regular user's.
      (isSpecialAccess
        ? getSpecialAccessEngineersDropdown(session.token)
        : getEngineersDropdown(session.token))
        .then((res) => setEngineersList(res.engineers))
        .catch(handleBackgroundError);
      refreshRtplStatusGroups();
      // The user-only /record-layout endpoint 401s for special access; its scoped layout
      // is loaded by the dedicated effect below, so don't fire a call that can only fail
      // and surface an "Operation failed" banner.
      if (!isSpecialAccess) {
        getRecordLayout(session.token)
          .then((layout) => setRecordLayout(layout?.orderedColumns ?? null))
          .catch(handleBackgroundError);
      }
    } else {
      setHistorySessions([]);
      setEngineersList([]);
      setRtplStatusGroups([]);
      hasAutoRestoredHistoryRef.current = false;
    }
  }, [session]);

  // Special-access logins are not rows in `users`, so the user-only /record-layout
  // endpoint 401s for them. They have their own scoped layout store — read it from
  // there so the records grid honours the layout they saved in the Admin Console.
  useEffect(() => {
    if (!isSpecialAccess || !session) return;
    getSpecialAccessRecordLayout(session.token)
      .then((layout) => setRecordLayout(layout?.orderedColumns ?? null))
      .catch(() => setRecordLayout(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSpecialAccess, session?.token]);

  // Keep refs of active state to prevent rebuilding the interval timer on every input/button state change
  const editingSerialNoRef = useRef(editingSerialNo);
  editingSerialNoRef.current = editingSerialNo;

  const savingSerialNoRef = useRef(savingSerialNo);
  savingSerialNoRef.current = savingSerialNo;

  const isBusyRef = useRef(isBusy);
  isBusyRef.current = isBusy;

  // Referenced from the background poll to auto-switch onto a newer report
  // without rebuilding the poll timer on every render. `restoreHistorySession`
  // is a hoisted function declaration, so it is defined here even though it
  // appears later in the file; reassign each render to keep the ref current.
  const restoreHistorySessionRef = useRef(restoreHistorySession);
  restoreHistorySessionRef.current = restoreHistorySession;

  // Background upload watcher. This intentionally does NOT re-fetch or re-merge
  // the report the user is working on — doing so every few seconds reloaded the
  // grid and reverted rows the user had just saved (a save that hadn't yet
  // committed when the regenerate read the DB would come back stale). The user's
  // own edits are already reflected locally by saveEditing from the API
  // response, so no periodic refresh is needed. The ONLY job here is to detect a
  // genuinely NEW upload (a new report created AFTER this one loaded) and switch
  // the user onto it — never a reload of the current report.
  useEffect(() => {
    // Runs for EVERY session viewing a report, not just the one that uploaded:
    // since the FieldEZ worker took over uploads, most new reports are created
    // by a session other than the viewer's, and CRM users who never upload
    // must still be moved onto them.
    //
    // EXCEPT special access: this poll reads /report-history, which is user-only, so
    // every tick 401'd and raised a failure banner — once on load and then every 15
    // seconds for the whole session, which made working screens look broken too.
    // Their own scoped endpoint already refetches the latest report each minute, so
    // they need no auto-switch here.
    if (!session || !report?.reportId || isSpecialAccess) return;

    const token = session.token;
    const currentReportDate = report.reportDate;
    const currentRegionId = regionId;
    const currentReportId = report.reportId;

    let timerId: NodeJS.Timeout;
    // Newest report timestamp known when this report loaded. Only a report
    // uploaded strictly after this triggers an auto-switch. `null` until the
    // first check records the baseline (so pre-existing reports never switch).
    let baselineNewestCreatedAt: string | null = null;
    const POLL_MS = 15000;

    async function checkForNewUpload() {
      // Never interrupt an in-progress edit / save / busy operation.
      if (
        savingSerialNoRef.current !== null ||
        isBusyRef.current ||
        editingSerialNoRef.current !== null
      ) {
        timerId = setTimeout(checkForNewUpload, POLL_MS);
        return;
      }

      try {
        const sessions = await getReportHistory(token);
        const newest = sessions
          .filter(
            (s) =>
              s.status === "COMPLETED" &&
              s.reportId !== null &&
              s.reportDate === currentReportDate &&
              // Region compatibility, not strict equality: worker/combined
              // uploads carry regionId null but contain every region's rows,
              // so they must stay followable (strict equality made both sides
              // unmatchable, and nobody ever switched onto worker-created
              // reports — Evening entries kept landing on stale ones). What a
              // multi-region login must NOT follow is a single-region upload:
              // see isAutoSwitchCandidate.
              isAutoSwitchCandidate({
                reportRegionId: s.regionId,
                currentRegionId,
              }),
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

        if (newest) {
          if (baselineNewestCreatedAt === null) {
            // First check: record what already exists; do not switch.
            baselineNewestCreatedAt = newest.createdAt;
          } else if (
            newest.createdAt > baselineNewestCreatedAt &&
            newest.reportId !== currentReportId &&
            restoreHistorySessionRef.current
          ) {
            // A genuinely NEW report was uploaded after this one loaded — move
            // the user onto it. This is the ONLY auto-switch trigger.
            await restoreHistorySessionRef.current(newest, {
              closeHistoryPanel: true,
              successMessage: "Loaded the latest uploaded report for this day.",
            });
            return; // effect re-initialises on the new report; stop this cycle
          }
        }
      } catch (error) {
        if (isApiAuthError(error)) {
          handleBackgroundError(error);
        } else {
          // Surfaced, not just logged: a failing backend used to be completely
          // invisible here — the workspace simply stopped updating, which reads
          // as "stuck loading". The poll keeps running and self-heals.
          console.error("Background upload check failed:", error);
          setMessage(
            "Could not reach the server to check for new uploads. Showing the last loaded report; retrying…",
          );
        }
      } finally {
        timerId = setTimeout(checkForNewUpload, POLL_MS);
      }
    }

    timerId = setTimeout(checkForNewUpload, POLL_MS);

    return () => {
      clearTimeout(timerId);
    };
  }, [
    session,
    report?.reportId,
    regionId,
    isSpecialAccess,
  ]);


  async function runAction(action: () => Promise<void>) {
    setIsBusy(true);
    setMessage(null);

    try {
      await action();
    } catch (error) {
      if (isCurrentSessionAuthError(error)) {
        handleSessionExpired();
      } else {
        setMessage(error instanceof Error ? error.message : "Operation failed");
      }
    } finally {
      setIsBusy(false);
    }
  }

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const loginUsername = username.trim();
    if (!loginUsername || !password) {
      setMessage("Enter your username and password to continue.");
      return;
    }

    await runAction(async () => {
      const nextSession = await login(loginUsername, password);
      // Special-access AND vendor-access logins carry their scope on a sibling field; fold
      // it onto the stored user so the whole session travels together. A vendor login is
      // then bounced to the isolated /vendor portal by the effect near the top of this
      // component. (Regular users are unaffected — both siblings are absent for them.)
      const storedUser = nextSession.specialAccess
        ? { ...nextSession.user, specialAccess: nextSession.specialAccess }
        : nextSession.vendorAccess
          ? { ...nextSession.user, vendorAccess: nextSession.vendorAccess }
          : nextSession.user;
      window.localStorage.setItem("opencall.token", nextSession.token);
      window.localStorage.setItem("opencall.user", JSON.stringify(storedUser));
      // Vendor logins belong in the isolated /vendor portal — redirect immediately, so the
      // main workspace never even renders for them.
      if (nextSession.user.role === "VENDOR_ACCESS") {
        window.location.replace("/vendor");
        return;
      }
      setSession({ ...nextSession, user: storedUser });
      setRegionId(nextSession.user.regionId ?? "");
      setUsername("");
      setPassword("");
      if (nextSession.user.mustChangePassword) {
        window.location.href = "/me/password";
      }
    });
  }

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!session) {
      setMessage("Login required");
      return;
    }

    const flexWipReport = files.flexWipReport?.[0];
    const renderwaysReport = files.renderwaysReport ?? [];
    const callPlan = files.callPlan ?? [];

    if (!flexWipReport) {
      setMessage("Flex WIP Report is required before processing");
      return;
    }

    // The upload's region scope is EXPLICIT: the drawer's picker for
    // super admins ("" = All regions), the account's own region for region
    // admins (the backend forces it anyway). Never the ambient `regionId`
    // state — a history restore used to leak an old session's region into it
    // and silently drop other regions' new calls (2026-07-27 incident).
    const effectiveUploadRegionId =
      session.user.role === "REGION_ADMIN" ? regionId : uploadRegionId;

    await runAction(async () => {
      const result = await uploadReports({
        token: session.token,
        regionId: effectiveUploadRegionId,
        flexWipReport,
        ...(renderwaysReport.length > 0 ? { renderwaysReport } : {}),
        ...(callPlan.length > 0 ? { callPlan } : {}),
      });
      setUpload(result);
      setPreview(null);
      // These batches are this tab's own upload, so an on-demand preview should ask
      // about the ambient region, not whichever session was restored earlier.
      setPreviewScopeRegionId(null);
      setReport(null);
      setEditingSerialNo(null);
      setSavingSerialNo(null);
      setDraftOutput({});
      setReportDate(todayIsoDate());
      setRtplAnalyticsDate(todayIsoDate());
      setWorkspaceView("overview");
      setIsUploadDrawerOpen(false);

      if (result.scopeWarning) {
        const dropped =
          result.scopeWarning.outOfScopeRowCount +
          result.scopeWarning.blankWorkLocationRowCount;
        setMessage(
          `Warning: this upload is scoped to ${result.scopeWarning.regionName}, but the file has ${dropped} row(s) outside that region (e.g. ${result.scopeWarning.sampleTicketIds.slice(0, 3).join(", ")}). Those calls will NOT appear in the report. For a full all-region file, upload with region "All regions".`,
        );
      }

      // Refresh history to get the draft
      await refreshHistory();
    });
  }

  async function handlePreview() {
    if (!session) {
      setMessage("Login required");
      return;
    }

    await runAction(async () => {
      setPreview(
        await previewMatches({
          token: session.token,
          regionId,
          ...batchIds,
        }),
      );
      setSelectedPreviewCategory(null);
    });
  }

  async function handleGenerate() {
    if (!session) {
      setMessage("Login required");
      return;
    }

    await runAction(async () => {
      const generated = await generateReport({
        token: session.token,
        regionId,
        reportDate,
        ...batchIds,
      });
      setReport(generated);
      window.localStorage.setItem(LAST_HISTORY_SESSION_KEY, generated.sessionId);
      setWorkspaceView("overview");
      setEditingSerialNo(null);
      setSavingSerialNo(null);
      setDraftOutput({});

      if (generated.regionScope && generated.regionScope.droppedFileRows > 0) {
        setMessage(
          `Warning: this report was generated region-scoped (${generated.regionScope.aspCodes.join(", ")}) and ${generated.regionScope.droppedFileRows} flex file row(s) outside that scope were ignored (e.g. ${generated.regionScope.droppedSampleTickets.slice(0, 3).join(", ")}). Those calls are NOT in this report.`,
        );
      }

      // Refresh history to see completed status
      await refreshHistory();
    });
  }

  function handleLogout() {
    window.localStorage.removeItem("opencall.token");
    window.localStorage.removeItem("opencall.user");
    setSession(null);
    setUploadRegionId("");
    setUpload(null);
    setPreview(null);
    setPreviewScopeRegionId(null);
    setReport(null);
    setEditingSerialNo(null);
    setSavingSerialNo(null);
    setDraftOutput({});
    setSelectedPreviewCategory(null);
    setWorkspaceView("overview");
    hasAutoRestoredHistoryRef.current = false;
  }

  async function restoreHistorySession(
    historySession: ReportHistorySession,
    {
      closeHistoryPanel = true,
      successMessage,
    }: Readonly<{
      closeHistoryPanel?: boolean;
      successMessage?: string;
    }> = {},
  ): Promise<boolean> {
    if (!session) return false;

    const detail = await getReportHistoryById(session.token, historySession.id);

    if (!detail.flexUploadBatchId) {
      setMessage("Refresh failed: selected history session has no Flex upload batch.");
      return false;
    }

    const mockBatches: UploadBatch[] = [];
    if (detail.flexUploadBatchId) {
      mockBatches.push({ id: detail.flexUploadBatchId, sourceType: "FLEX_WIP", originalFileName: "", status: "PROCESSED", rowCount: 0, errorCount: 0, createdAt: detail.createdAt });
    }
    if (detail.renderwaysUploadBatchId) {
      mockBatches.push({ id: detail.renderwaysUploadBatchId, sourceType: "RENDERWAYS", originalFileName: "", status: "PROCESSED", rowCount: 0, errorCount: 0, createdAt: detail.createdAt });
    }
    if (detail.callPlanUploadBatchId) {
      mockBatches.push({ id: detail.callPlanUploadBatchId, sourceType: "CALL_PLAN", originalFileName: "", status: "PROCESSED", rowCount: 0, errorCount: 0, createdAt: detail.createdAt });
    }

    const isRegionAdmin = session.user.role === "REGION_ADMIN";
    const effectiveRegionId = isRegionAdmin
      ? session.user.regionId ?? ""
      : detail.regionId || regionId;

    // Fetch phase. Everything is fetched BEFORE any state is touched.
    //
    // This used to clear `report`/`preview` up front and only re-populate them
    // after these awaits. When an await failed (a 500, a CORS/network blip, a
    // deploy) the function aborted with report === null, which blanks the whole
    // workspace — and because `report?.reportId` is a dependency of the 15s
    // background poll, the poll then early-returned forever and never retried.
    // The result looked exactly like the app hanging on "loading" until a manual
    // refresh. Failing here now leaves the previous report on screen instead.
    //
    // The match preview is NOT fetched here. It feeds one panel — Match Preview —
    // which is collapsed by default (`showMatchPreviewSection` starts false), and a
    // restore runs on every page load. /match/preview re-reads the same Flex,
    // Renderways and call-plan batches and runs the same matching pass as the
    // generate below, so prefetching it doubled the server work behind the
    // "Preparing your report" overlay to fill a panel nobody had opened. It is
    // loaded on demand instead, by the effect next to `canUseBatches`.
    const rep =
      detail.status === "COMPLETED"
        ? await generateReport({
            token: session.token,
            regionId: effectiveRegionId,
            reportDate: detail.reportDate ?? detail.createdAt.slice(0, 10),
            flexUploadBatchId: detail.flexUploadBatchId,
            ...(detail.renderwaysUploadBatchId ? { renderwaysUploadBatchId: detail.renderwaysUploadBatchId } : {}),
            ...(detail.callPlanUploadBatchId ? { callPlanUploadBatchId: detail.callPlanUploadBatchId } : {}),
          })
        : null;

    // Commit phase: no awaits past this point, so the workspace can never be left
    // half-restored. A draft (non-COMPLETED) session still yields report === null,
    // matching the previous behaviour.
    setUpload({ batches: mockBatches, validations: [], parseSummaries: [] });
    setEditingSerialNo(null);
    setSavingSerialNo(null);
    setDraftOutput({});
    setFiles({});

    // Deliberately NOT setRegionId(detail.regionId) here: adopting a restored
    // session's region into the ambient state silently region-scoped every
    // LATER upload from this tab, dropping other regions' new calls from the
    // report (2026-07-27 incident). The restore itself already used
    // `effectiveRegionId` for its own preview/generate calls above.
    if (detail.reportDate) {
      setReportDate(detail.reportDate);
      setRtplAnalyticsDate(detail.reportDate);
    }

    // Cleared, not carried over: a stale preview belongs to the batches of the
    // session we just left. Reopening the panel refetches it for this one.
    setPreview(null);
    setPreviewScopeRegionId(effectiveRegionId);
    setReport(rep);
    window.localStorage.setItem(LAST_HISTORY_SESSION_KEY, rep?.sessionId ?? detail.id);

    if (closeHistoryPanel) {
      setIsHistoryPanelOpen(false);
    }

    if (successMessage) {
      setMessage(successMessage);
    }

    return true;
  }

  async function handleHistoryOpen(historySession: ReportHistorySession) {
    if (!session) return;
    await runAction(async () => {
      await restoreHistorySession(historySession);
    });
  }

  async function handleHistoryRename(historySession: ReportHistorySession, newTitle: string) {
    if (!session) return;
    await runAction(async () => {
      await renameReportHistory(session.token, historySession.id, newTitle);
      await refreshHistory();
    });
  }



  async function handleHistoryDelete(historySession: ReportHistorySession) {
    if (!session) return;
    if (!window.confirm("Are you sure you want to delete this session?")) return;
    await runAction(async () => {
      await deleteReportHistory(session.token, historySession.id);
      await refreshHistory();
    });
  }

  const canUseBatches = Boolean(batchIds.flexUploadBatchId);

  // Loads the Match Preview panel the first time it is opened.
  //
  // The restore that runs on every page load deliberately does not prefetch this:
  // /match/preview repeats the whole matching pass that generating the report already
  // does, and the panel is collapsed by default. Fetching it when it is actually opened
  // costs the same request, just not on the critical path to seeing the dashboard.
  useEffect(() => {
    if (!showMatchPreviewSection || preview || !session || !canUseBatches) return;

    let cancelled = false;
    previewMatches({
      token: session.token,
      regionId: previewScopeRegionId ?? regionId,
      ...batchIds,
    })
      .then((result) => {
        if (!cancelled) setPreview(result);
      })
      // Surfaced, unlike the old prefetch which swallowed its errors: that one ran
      // invisibly on every load, so a banner there was noise over a workspace that
      // was otherwise fine. This one runs because somebody opened the panel, and a
      // panel that stays blank with no explanation is worse.
      .catch(handleBackgroundError);

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMatchPreviewSection, preview, session?.token, canUseBatches]);

  /**
   * Identity of the row the editor was opened on.
   *
   * `serialNo` is POSITIONAL: the generator assigns it as `index + 1` over rows
   * sorted by case-created time, recomputes it on every regeneration, and
   * re-attaches persisted rows by TICKET (`applyPersistedRowMetadata`) — never by
   * serial. So serial N can name a different work order after the report object
   * is replaced, and a save that looks the row up by serial alone can write the
   * draft onto the WRONG ticket. Anchor on the row id, which follows the ticket.
   */
  const editingRowAnchorRef = useRef<{ id: string | null; ticketId: string } | null>(
    null,
  );

  /**
   * The row an open editor refers to, or null when it is no longer in the report.
   * Callers must refuse to act on null rather than falling back to the serial —
   * acting on the wrong row is far worse than making the user reopen the record.
   */
  function resolveEditingRow(
    fromReport: GeneratedReportResponse | null,
    serialNo: number,
  ): GeneratedReportResponse["rows"][number] | null {
    if (!fromReport) return null;
    const anchor = editingRowAnchorRef.current;

    if (anchor?.id) {
      return fromReport.rows.find((candidate) => candidate.id === anchor.id) ?? null;
    }

    const bySerial =
      fromReport.rows.find((candidate) => candidate.serialNo === serialNo) ?? null;
    if (!bySerial) return null;

    // No id to anchor on (a row that has never been persisted). The serial is
    // all there is, so accept it only while it still names the same work order.
    if (anchor && String(bySerial.output["Ticket ID"] ?? "") !== anchor.ticketId) {
      return null;
    }
    return bySerial;
  }

  function startEditing(row: GeneratedReportResponse["rows"][number]) {
    // View-only special-access credentials cannot edit rows (the backend rejects the
    // save too); never put them into an edit state they cannot commit.
    if (!canEditRows) return;
    editingRowAnchorRef.current = {
      id: row.id ?? null,
      ticketId: String(row.output["Ticket ID"] ?? ""),
    };
    setEditingSerialNo(row.serialNo);
    setDraftOutput({ ...row.output });
    setSaveError(null);
  }

  function startModalEditing(row: GeneratedReportResponse["rows"][number]) {
    // The Ticket ID click is the only row action (the Action column is gone):
    // editors get the Work Order entry modal, view-only special-access logins
    // get the read-only case drawer instead of a silent no-op.
    if (!canEditRows) {
      setCaseDetailRow(row);
      return;
    }
    startEditing(row);
    setIsEditModalOpen(true);
  }

  function cancelEditing() {
    editingRowAnchorRef.current = null;
    setEditingSerialNo(null);
    setDraftOutput({});
    setIsEditModalOpen(false);
    setSaveError(null);
  }

  function patchValue(column: string): string | null {
    const value = String(draftOutputRef.current[column] ?? "").trim();
    return value && value !== MANUAL_ENTRY_REQUIRED ? value : null;
  }

  function buildReportRowPatchValues(
    row: GeneratedReportResponse["rows"][number],
  ): ReportRowPatchValues {
    const values: ReportRowPatchValues = {};

    for (const [column, apiField] of Object.entries(EDITABLE_COLUMN_API_FIELD)) {
      if (!apiField) {
        continue;
      }

      const draftValue = patchValue(column);
      const currentValue = String(row.output[column] ?? "").trim();
      const normalizedCurrent =
        currentValue && currentValue !== MANUAL_ENTRY_REQUIRED ? currentValue : null;

      if (draftValue === normalizedCurrent) {
        continue;
      }

      // Cleared back to "Entry"/blank: send an explicit null so the backend
      // empties the field. Clears used to be dropped from the payload, so an
      // accidentally assigned engineer (or any set field) could never be
      // un-set — the old value silently survived the save.
      if (draftValue === null) {
        values[apiField as keyof ReportRowPatchValues] = null;
        continue;
      }

      if (apiField === "case_created_time") {
        const timestamp = parseEditableDateTime(draftValue);

        if (Number.isNaN(timestamp)) {
          throw new Error("Case Created Time must be a valid date/time.");
        }

        values[apiField as keyof ReportRowPatchValues] = new Date(timestamp).toISOString();
        continue;
      }

      values[apiField as keyof ReportRowPatchValues] = draftValue;
    }

    return values;
  }

  function outputFromPersistedRow(
    output: Record<string, string | number>,
    persisted: EditedReportRowResponse,
  ): Record<string, string | number> {
    const nextOutput = { ...output };

    for (const [column, responseField] of Object.entries(EDITED_RESPONSE_COLUMN)) {
      if (!responseField) {
        continue;
      }

      const value = persisted[responseField];
      const displayValue = column === "Case Created Time"
        ? formatDisplayDateTime(value)
        : value;
      // "Current Remarks" and "Evening status" are optional — an empty value
      // stays blank rather than being flagged as a missing manual entry.
      const emptyFallback =
        column === "Current Remarks" || column === "Evening status"
          ? ""
          : MANUAL_ENTRY_REQUIRED;
      nextOutput[column] =
        typeof displayValue === "string" && displayValue.trim().length > 0
          ? displayValue
          : emptyFallback;
    }

    return nextOutput;
  }

  async function saveEditing(serialNo: number) {
    if (!session) {
      setMessage("Login required");
      return;
    }

    const currentReport = report;
    const row = resolveEditingRow(currentReport, serialNo);

    if (!currentReport) {
      return;
    }

    // The anchored work order is no longer in the loaded report (it was replaced
    // by a newer one that no longer carries this ticket). Refuse rather than fall
    // back to the positional serial, which by now may name a different case. The
    // modal stays open with the typed values intact so nothing is lost.
    if (!row) {
      const reason =
        "This work order is no longer in the loaded report. Your entries are still on screen — close this window, reopen the record, and save again.";
      setMessage(`Save failed: ${reason}`);
      setSaveError(reason);
      return;
    }

    if (!row.id) {
      setMessage("Save failed: this row has not been persisted yet. Regenerate the report and try again.");
      setSaveError("This row has not been persisted yet. Regenerate the report and try again.");
      return;
    }

    setSavingSerialNo(serialNo);
    setMessage(null);
    setSaveError(null);

    try {
      const values = buildReportRowPatchValues(row);

      if (Object.keys(values).length === 0) {
        cancelEditing();
        return;
      }

      // Feature A — scheduling requires an engineer. Mirror of the server guard
      // so the user gets instant feedback and we don't fire a doomed PATCH. The
      // server re-enforces this (special-access / direct-API saves bypass here).
      const settingScheduled =
        isScheduledStatus(values.rtpl_status ?? undefined) ||
        isScheduledStatus(values.evening_rtpl_status ?? undefined);
      if (settingScheduled) {
        const effectiveEngineer = (
          "engineer" in values
            ? values.engineer ?? ""
            : String(row.output["Engineer"] ?? "")
        ).trim();
        if (!effectiveEngineer || effectiveEngineer === MANUAL_ENTRY_REQUIRED) {
          setSaveError("You must assign an engineer before scheduling.");
          setSavingSerialNo(null);
          return;
        }
        // On a scheduling save the Current Remarks box is authoritative: the
        // live preview effect has already filled it with the generated
        // "Scheduled on <today>" line (or the user adjusted/typed their own).
        // Send it even when unchanged from the persisted value — otherwise
        // the patch omits remarks and the backend regenerates over a remark
        // the user saw intact in the editor. An empty box still sends null,
        // letting the backend write the generated line (old behaviour).
        if (!("remarks" in values)) {
          values.remarks = patchValue("Current Remarks");
        }
      }

      // Special-access logins are not `users` rows, so PATCH /report-rows/:id (which is
      // role-gated to SUPER_ADMIN / REGION_ADMIN) 401s for them. They save through their
      // own endpoint, which re-checks permission level, regions and data scope.
      const persisted = isSpecialAccess
        ? await updateSpecialAccessReportRow({
            token: session.token,
            rowId: row.id,
            values,
          })
        : await updateReportRow({
            token: session.token,
            rowId: row.id,
            values,
          });
      const editedApiFields = new Set(Object.keys(values));

      // Stamped AFTER the server confirmed the write, so it is at or after the
      // commit: any background refresh whose request started earlier than this
      // is now known to carry a pre-save snapshot and gets dropped rather than
      // reverting the row the user just saved.
      reportMutatedAtRef.current = Date.now();

      setReport((latestReport) => {
        if (!latestReport) {
          return latestReport;
        }

        return {
          ...latestReport,
          rows: latestReport.rows.map((latestRow) =>
            latestRow.id === row.id
              ? {
                ...latestRow,
                output: outputFromPersistedRow(
                  { ...latestRow.output },
                  persisted,
                ),
                carryForward: {
                  ...latestRow.carryForward,
                  carriedForwardFields:
                    persisted.carriedForwardFields ??
                    latestRow.carryForward.carriedForwardFields.filter((field) => {
                      const column = Object.entries(MANUAL_FIELD_BY_COLUMN).find(
                        ([, manualField]) => manualField === field,
                      )?.[0];
                      const apiField = column ? EDITABLE_COLUMN_API_FIELD[column] : null;
                      return apiField ? !editedApiFields.has(apiField) : true;
                    }),
                  manualFieldsCompleted: persisted.manualFieldsCompleted,
                  manualFieldsMissing: persisted.manualFieldsMissing,
                },
                updatedAt: persisted.updatedAt,
                updatedBy: persisted.updatedBy,
                rowEditable: persisted.rowEditable,
                carryForwardSource: persisted.carryForwardSource,
              }
              : latestRow,
          ),
        };
      });
      cancelEditing();
      if (persisted.rtplStatusChange) {
        const change = persisted.rtplStatusChange;
        const changeKey = change.id ?? `${change.rowId}:${change.changedAt}`;

        if (dateIsoInIst(change.changedAt) === rtplAnalyticsDate) {
          setRtplStatusChanges((currentChanges) => [
            change,
            ...currentChanges.filter(
              (existingChange) =>
                (existingChange.id ?? `${existingChange.rowId}:${existingChange.changedAt}`) !==
                changeKey,
            ),
          ].slice(0, RTPL_STATUS_CHANGE_LIMIT));
        }
        setMessage(
          `RTPL status changed for WO ${change.ticketId || row.output["Ticket ID"] || serialNo}: ${formatRtplStatusValue(change.fromStatus)} -> ${formatRtplStatusValue(change.toStatus)} at ${formatRtplChangeTime(change.changedAt)}.`,
        );
      } else {
        setMessage("Row saved.");
      }
    } catch (error) {
      setReport(currentReport);
      const reason = error instanceof Error ? error.message : "Unknown error";
      setMessage(`Save failed: ${reason}`);
      setSaveError(reason);
    } finally {
      setSavingSerialNo(null);
    }
  }

  async function handleDeleteRow(serialNo: number) {
    if (!session) {
      setMessage("Login required");
      return;
    }

    const currentReport = report;
    // Anchored the same way as the save, and for a stronger reason: deleting by
    // a positional serial after a report swap would remove the wrong case.
    const row = resolveEditingRow(currentReport, serialNo);

    if (!currentReport) {
      return;
    }

    if (!row) {
      setMessage(
        "Delete failed: this work order is no longer in the loaded report. Reopen the record and try again.",
      );
      return;
    }

    if (!row.id) {
      setMessage("Delete failed: this row has not been persisted yet.");
      return;
    }

    if (!window.confirm(`Are you sure you want to delete case ${row.output["Ticket ID"] ?? serialNo}? It will be removed from tomorrow's report generation.`)) {
      return;
    }

    setSavingSerialNo(serialNo);
    setMessage(null);

    try {
      await deleteReportRow(session.token, row.id);

      // Same stale-refresh guard as a save — without it a background refresh
      // already in flight brings the deleted row straight back.
      reportMutatedAtRef.current = Date.now();

      setReport((latestReport) => {
        if (!latestReport) {
          return latestReport;
        }

        return {
          ...latestReport,
          rows: latestReport.rows.filter((latestRow) => latestRow.id !== row.id),
        };
      });
      cancelEditing();
      setMessage("Row deleted successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? `Delete failed: ${error.message}` : "Delete failed");
    } finally {
      setSavingSerialNo(null);
    }
  }

  function exportReport(download: (report: GeneratedReportResponse) => void) {
    if (!report) {
      return;
    }

    const scopedRows = (rows: readonly ReportRow[]): ReportRow[] =>
      rows.filter((row) => {
        const rowRegion = String(row.output["Work Location"] ?? "").trim().toUpperCase();
        const targetRegion = String(selectedRegion ?? "").trim().toUpperCase();
        const matchRegion =
          selectedRegion === "ALL" ||
          !selectedRegion ||
          rowRegion === targetRegion;

        const rowCode = String(row.output["WO OTC CODE"] ?? "").trim().toUpperCase();
        const targetCode = String(selectedWoOtcCode ?? "").trim().toUpperCase();
        const matchCode = !selectedWoOtcCode || rowCode === targetCode;
        return matchRegion && matchCode;
      });
    const applyActiveTableFilters = (rows: readonly ReportRow[]): ReportRow[] => {
      const nextRows = colFilters.activeFilterCount > 0
        ? colFilters.filteredRows(rows)
        : [...rows];
      return nextRows.filter((row) => rowMatchesRecordSearch(row, recordsSearchQuery));
    };

    const hasExistingExportFilter = Boolean(selectedRegion || selectedWoOtcCode);
    const hasColumnFilter = colFilters.activeFilterCount > 0;
    const hasRecordsSearchFilter = recordsSearchQuery.trim().length > 0;
    const hasConsumerFilter = showConsumerOnly;
    const hasCommercialFilter = showCommercialOnly;
    const hasWarrantyFilter = showWarrantyOnly;
    const hasNonWarrantyFilter = showNonWarrantyOnly;
    const hasCissFilter = showCissOnly;
    const hasRcaFilter = showRcaOnly;
    const hasTradeFilter = showTradeOnly;
    const hasClosedFilter = showClosedOnly;
    const hasPrintFilter = printCaseFilter !== null;
    const hasPcFilter = showPcOnly;
    const isRtplRegionFiltered = selectedRtplRegion !== ALL_REGIONS_FILTER;

    let exportRows: ReportRow[] | null = null;

    if (hasClosedFilter) {
      const scopedClosedRows = scopedRows(closedRows);
      exportRows = applyActiveTableFilters(scopedClosedRows);
    } else if (
      hasConsumerFilter ||
      hasCommercialFilter ||
      hasWarrantyFilter ||
      hasNonWarrantyFilter ||
      hasCissFilter ||
      hasRcaFilter ||
      hasTradeFilter ||
      hasPrintFilter ||
      hasPcFilter
    ) {
      // Customer / warranty / special-case scope (mutually exclusive)...
      const scopeRows = hasConsumerFilter
        ? consumerRows
        : hasCommercialFilter
          ? commercialRows
          : hasWarrantyFilter
            ? warrantyRows
            : hasNonWarrantyFilter
              ? nonWarrantyRows
              : hasCissFilter
                ? cissRows
                : hasRcaFilter
                  ? rcaRows
                  : hasTradeFilter
                    ? tradeRows
                    : activeRows;

      // ...with the segment-product filter composed on top, mirroring the
      // displayed table (tableBaseRows).
      const scopedProductRows = hasPcFilter
        ? scopeRows.filter(isPcCase)
        : printCaseFilter === "installation"
          ? scopeRows.filter(isPrintInstallationCase)
          : printCaseFilter === "fix"
            ? scopeRows.filter(isPrintFixCase)
            : printCaseFilter === "all"
              ? scopeRows.filter(isPrintCase)
              : scopeRows;
      exportRows = applyActiveTableFilters(scopedRows(scopedProductRows));
    } else if (isRtplRegionFiltered && !hasExistingExportFilter && !hasColumnFilter && !hasRecordsSearchFilter) {
      exportRows = rtplAnalyticsRows;
    } else if (hasExistingExportFilter || hasColumnFilter || hasRecordsSearchFilter) {
      exportRows = filteredRows;
    }

    // Unfiltered = the whole brand on screen: Acer's calls on the Acer tab, HP's
    // everywhere else — never the two mixed.
    const rowsToExport = exportRows ?? (brandScopedReport ?? report).rows;

    if (rowsToExport.length === 0) {
      setMessage("Export skipped: the active filters do not contain any records.");
      return;
    }

    const exportIncompleteCellCount = countManualRequiredCells(rowsToExport);

    if (
      exportIncompleteCellCount > 0 &&
      !window.confirm(
        `${exportIncompleteCellCount} field(s) still require manual entry in this export. Export anyway?`,
      )
    ) {
      setMessage("Export paused: complete highlighted manual-entry fields first.");
      return;
    }

    download(rowsToExport === report.rows ? report : reportWithRows(report, rowsToExport));
  }

  // One workbook, one button: the exact old pivot export (native PivotTable)
  // plus a styled "Records" sheet showing the table exactly as the employee
  // sees it — their column layout/order, filters, search, and sort, with the
  // on-screen blue header.
  //
  // Filename: Renderways_Technology_Pvt_Ltd[_Region]_OCR_BOD|EOD_15-July.xlsx.
  // EOD only once every open call's Evening status is filled (see
  // buildOcrExportFilename).
  //
  // The region in the name follows what was actually EXPORTED. The workbook
  // carries `filteredRows`, so picking Chennai in the ASP Code filter exports
  // Chennai's calls — and the file was still landing as the plain company name,
  // making a folder of per-ASP exports indistinguishable. The selected ASP wins;
  // a REGION_ADMIN (whose report only ever holds their own region, and who has
  // no ASP picker when there is a single option) falls back to that region.
  function exportRecordsExcel() {
    const selectedAspRegionName =
      selectedRegion && selectedRegion !== ALL_REGIONS_FILTER
        ? // The picker's own label first, then the report metadata (which still
          // names a region whose calls are all closed, so the dropdown has no
          // entry for it), and only then the bare ASP code — never nothing.
          aspCodeFilterOptions.find((entry) => entry.aspCode === selectedRegion)
            ?.regionName ||
          report?.regionBreakdown?.find(
            (entry) => entry.aspCode?.toUpperCase() === selectedRegion.toUpperCase(),
          )?.regionName ||
          selectedRegion
        : null;
    const exportRegionName =
      selectedAspRegionName ??
      (session?.user?.role === "REGION_ADMIN"
        ? report?.regionBreakdown?.[0]?.regionName ?? null
        : null);
    exportReport((r) =>
      void downloadReportAsXlsx(
        r,
        { rows: filteredRows, columns: visibleColumns },
        { regionName: exportRegionName },
      ),
    );
  }

  async function openRecordsWithFilter({
    region,
    woOtcCode,
    rtplStatus,
    rtplStatuses,
    flexStatus,
    segment,
    segments,
    workLocations,
    wipAging,
    wipAgings,
    engineers,
    printCase = null,
    pcOnly = false,
    cissOnly = false,
    rcaOnly = false,
    tradeOnly = false,
    closedOnly = false,
    consumerOnly = false,
    commercialOnly = false,
    warrantyOnly = false,
    nonWarrantyOnly = false,
    ticketIds = null,
    reportDate = null,
  }: Readonly<{
    region?: string | null;
    woOtcCode?: string | null;
    rtplStatus?: string | null;
    rtplStatuses?: readonly string[] | null;
    flexStatus?: string | null;
    segment?: string | null;
    segments?: readonly string[] | null;
    workLocations?: readonly string[] | null;
    wipAging?: string | null;
    wipAgings?: readonly string[] | null;
    engineers?: readonly string[] | null;
    printCase?: PrintCaseFilter | null;
    pcOnly?: boolean;
    cissOnly?: boolean;
    rcaOnly?: boolean;
    tradeOnly?: boolean;
    closedOnly?: boolean;
    consumerOnly?: boolean;
    commercialOnly?: boolean;
    warrantyOnly?: boolean;
    nonWarrantyOnly?: boolean;
    ticketIds?: readonly string[] | null;
    /**
     * The day the caller's numbers were counted over, as YYYY-MM-DD.
     *
     * The records TABLE is date-blind: useRecordRowSets reads `report`, the
     * workspace report, and no date narrows it. So a caller counting a PAST day
     * (Engineer Productivity on a specific date) handed over ticket ids that
     * today's rows cannot match — the calls that closed that day have left the
     * working list by the next morning, and "8 assigned" opened onto only the 3
     * still open. Setting rtplAnalyticsDate alone does NOT fix this; that date
     * only drives the RTPL/BOD-EOD panel above the table.
     *
     * Bringing the day's report into the workspace is what makes the ids match,
     * and it is the same thing opening that day from Report History does.
     * Null means "leave Records on the day it is already showing".
     */
    reportDate?: string | null;
  }>) {
    // A drill-down onto specific tickets (Engineer Productivity) opens the tab
    // their brand is on; any other drill-down is about HP calls.
    setRecordsBrand(
      ticketIds && ticketIds.length > 0 &&
        ticketIds.every((id) => rowBrand({ output: { "Ticket ID": id } }) === "ACER")
        ? "ACER"
        : "HP",
    );
    // Before any filter is set, because restoring swaps the rows the filter is
    // about to be applied to.
    if (reportDate && report?.reportDate !== reportDate) {
      // The day's FINAL report = its most recent completed session, the same
      // one Engineer Productivity counted from.
      const daySession = findFinalSessionForDay(historySessions, reportDate);

      if (daySession) {
        // Tells the report-changed effect that this swap is deliberate, so it
        // leaves the region and the productivity date alone.
        drillDownRestoreRef.current = true;
        await runAction(async () => {
          await restoreHistorySession(daySession, { closeHistoryPanel: false });
        });
      } else {
        // Special access has no history sessions to restore from — it reads the
        // day through the scoped endpoint. That report is already cached by the
        // productivity fetch, so reuse it rather than leaving the wrong day up.
        const cached = productivityDayReportCacheRef.current.get(reportDate);
        if (cached) {
          // Same deliberate swap as the restore above, same guard.
          drillDownRestoreRef.current = true;
          setReport(cached);
          setReportDate(reportDate);
          setRtplAnalyticsDate(reportDate);
        }
      }
    }
    setSelectedRegion(region ?? null);
    setSelectedWoOtcCode(woOtcCode ?? null);
    setShowCissOnly(cissOnly);
    setShowRcaOnly(rcaOnly);
    setShowTradeOnly(tradeOnly);
    setShowClosedOnly(closedOnly);
    setShowConsumerOnly(consumerOnly);
    setShowCommercialOnly(commercialOnly);
    setShowWarrantyOnly(warrantyOnly);
    setShowNonWarrantyOnly(nonWarrantyOnly);
    setShowPcOnly(pcOnly);
    setPrintCaseFilter(printCase);
    setSelectedRtplRegion(region && region !== "ALL" ? region : ALL_REGIONS_FILTER);
    colFilters.resetAll();
    if (ticketIds && ticketIds.length > 0) {
      colFilters.setColumnFilter("Ticket ID", new Set(ticketIds));
    }
    if (rtplStatus) {
      colFilters.setColumnFilter("RTPL status", new Set([rtplStatus]));
    }
    if (rtplStatuses && rtplStatuses.length > 0) {
      colFilters.setColumnFilter("RTPL status", new Set(rtplStatuses));
    }
    if (flexStatus) {
      colFilters.setColumnFilter("Flex Status", new Set([flexStatus]));
    }
    if (segment) {
      colFilters.setColumnFilter("Segment", new Set([segment]));
    }
    if (segments !== null && segments !== undefined) {
      colFilters.setColumnFilter("Segment", new Set(segments));
    }
    if (workLocations !== null && workLocations !== undefined) {
      colFilters.setColumnFilter("Work Location", new Set(workLocations));
    }
    if (wipAging) {
      colFilters.setColumnFilter("WIP aging", new Set([wipAging]));
    }
    if (wipAgings && wipAgings.length > 0) {
      colFilters.setColumnFilter("WIP aging", new Set(wipAgings));
    }
    if (engineers && engineers.length > 0) {
      colFilters.setColumnFilter("Engineer", new Set(engineers));
    }
    setWorkspaceView("records");
  }

  function openPivotSegmentFilter(): void {
    setDraftPivotSegments(selectedPivotSegments);
    setIsPivotSegmentFilterOpen(true);
  }

  function toggleDraftPivotSegment(segment: string): void {
    setDraftPivotSegments((current) => {
      const currentValues = current ?? rtplWipPivot.segmentOptions.map((option) => option.value);

      return currentValues.includes(segment)
        ? currentValues.filter((value) => value !== segment)
        : [...currentValues, segment];
    });
  }

  function applyPivotSegmentFilter(): void {
    const allSegments = rtplWipPivot.segmentOptions.map((option) => option.value);
    const nextSelection =
      draftPivotSegments !== null && draftPivotSegments.length === allSegments.length
        ? null
        : draftPivotSegments;

    setSelectedPivotSegments(nextSelection);
    setIsPivotSegmentFilterOpen(false);
  }

  function openPivotLocationFilter(): void {
    setDraftPivotLocations(selectedPivotLocations);
    setIsPivotLocationFilterOpen(true);
  }

  function toggleDraftPivotLocation(location: string): void {
    setDraftPivotLocations((current) => {
      const currentValues = current ?? [...availableLocationValues];

      return currentValues.includes(location)
        ? currentValues.filter((value) => value !== location)
        : [...currentValues, location];
    });
  }

  function applyPivotLocationFilter(): void {
    const allLocations = availableLocationValues;
    const nextSelection =
      draftPivotLocations !== null && draftPivotLocations.length === allLocations.length
        ? null
        : draftPivotLocations;

    setSelectedPivotLocations(nextSelection);
    setIsPivotLocationFilterOpen(false);
  }

  function openPivotRecords({
    rtplStatus,
    wipAging,
  }: Readonly<{
    rtplStatus?: string;
    wipAging?: string;
  }>): void {
    const targetStatus = rtplStatus ?? null;
    const targetWip = wipAging ?? null;

    if (pivotActiveStatus === targetStatus && pivotActiveWipAging === targetWip) {
      setPivotActiveStatus(null);
      setPivotActiveWipAging(null);
    } else {
      setPivotActiveStatus(targetStatus);
      setPivotActiveWipAging(targetWip);
    }
  }

  // Switching Records between HP and Acer starts the other brand clean: HP's
  // category cards (Warranty, Consumer, Closed only…), WO OTC chip, column filters
  // and search would otherwise stay applied, invisibly, and could empty the Acer
  // table. The region choice is kept — it means the same branch on both tabs.
  const switchRecordsBrand = (brand: RecordsBrand) => {
    if (brand === recordsBrand) return;
    setRecordsBrand(brand);
    setBrandNotice(null);
    setSelectedWoOtcCode(null);
    setShowClosedOnly(false);
    setShowConsumerOnly(false);
    setShowCommercialOnly(false);
    setShowWarrantyOnly(false);
    setShowNonWarrantyOnly(false);
    setShowCissOnly(false);
    setShowRcaOnly(false);
    setShowTradeOnly(false);
    setShowPcOnly(false);
    setPrintCaseFilter(null);
    setRecordsSearchQuery("");
    setSelectedRtplCaseScope("overall");
    colFilters.resetAll();
  };

  const onShowAllRegions = () => {
    setSelectedRegion(null);
    setSelectedWoOtcCode(null);
    setShowClosedOnly(false);
    setShowCissOnly(false);
    setShowRcaOnly(false);
    setShowTradeOnly(false);
    setPrintCaseFilter(null);
    colFilters.resetAll();
  };

  // Drives the overview region dropdown. Switching region clears any case-type
  // scope (same reset as "Show All Regions") so the chosen region starts clean.
  const selectOverviewRegion = (value: string) => {
    setSelectedWoOtcCode(null);
    setShowClosedOnly(false);
    setShowCissOnly(false);
    setShowRcaOnly(false);
    setShowTradeOnly(false);
    setPrintCaseFilter(null);
    colFilters.resetAll();

    if (value === "ALL") {
      setSelectedRegion(null);
      setSelectedRtplRegion(ALL_REGIONS_FILTER);
    } else {
      setSelectedRegion(value);
      setSelectedRtplRegion(value);
    }
  };

  // The RTPL panel is embedded at the top of the records view and doubles as the
  // records filter. Its scope/region tabs previously only re-computed the
  // analytics cards, leaving the records table below unchanged — so selecting
  // e.g. Trade + Salem "did nothing" to the list. These handlers mirror the tab
  // selection into the records-table filter state and clear the status column
  // filter, so the table shows the full scope+region set to drill into. Region
  // and scope are independent — changing one keeps the other.
  const selectRecordsRtplScope = (scope: RtplCaseScope) => {
    setSelectedRtplCaseScope(scope);
    setSelectedWoOtcCode(null);
    setShowClosedOnly(false);
    setShowConsumerOnly(false);
    setShowCommercialOnly(false);
    setShowCissOnly(false);
    setShowRcaOnly(false);
    setShowPcOnly(false);
    setPrintCaseFilter(null);
    setShowNonWarrantyOnly(false);
    setShowWarrantyOnly(scope === "warranty");
    setShowTradeOnly(scope === "trade");
    colFilters.resetAll();
  };

  const selectRecordsRtplRegion = (value: string) => {
    setSelectedRtplRegion(value);
    setSelectedRegion(value === ALL_REGIONS_FILTER ? null : value);
    setSelectedWoOtcCode(null);
    colFilters.resetAll();
  };

  // ASP Code options for the full-screen records toolbar. Sourced from the report's
  // own region breakdown, so a special-access credential only ever sees the regions
  // it was granted (the report is filtered server-side before it reaches the browser).
  const aspCodeFilterOptions = useMemo(
    () =>
      activeRegionBreakdown
        .filter((entry) => entry.count > 0 && Boolean(entry.aspCode?.trim()))
        .map((entry) => ({
          aspCode: entry.aspCode.trim().toUpperCase(),
          regionName: entry.regionName?.trim() ?? "",
          count: entry.count,
        }))
        .sort((a, b) => a.aspCode.localeCompare(b.aspCode)),
    [activeRegionBreakdown],
  );

  // Engineers offered by the row editor's Engineer picker. While the table is
  // narrowed to one ASP code every visible row belongs to that region, so the
  // picker follows: selecting CHENNAI offers Chennai's engineers, not everyone.
  // Fails open (see engineersForAspCode) — an empty picker would block
  // scheduling, which requires an engineer.
  const scopedEngineersList = useMemo(
    () => engineersForAspCode(engineersList, selectedRegion, ALL_REGIONS_FILTER),
    [engineersList, selectedRegion],
  );

  // Full-screen ASP filter. Keeps the RTPL region tab in sync (same as the overview
  // picker) but deliberately leaves the column filters alone — see the call site.
  const selectRecordsAspCode = (value: string) => {
    setSelectedRegion(value === ALL_REGIONS_FILTER ? null : value);
    setSelectedRtplRegion(value === ALL_REGIONS_FILTER ? ALL_REGIONS_FILTER : value);
    setSelectedWoOtcCode(null);
  };

  // Open rows scoped to the region chosen in the overview dropdown (null/"ALL"
  // → every region). Drives the operational-health header cards below.
  const regionScopedActiveRows = useMemo(() => {
    if (!selectedRegion || selectedRegion === "ALL") return activeRows;
    const target = selectedRegion.trim().toUpperCase();
    return activeRows.filter(
      (row) => String(row.output["Work Location"] ?? "").trim().toUpperCase() === target,
    );
  }, [activeRows, selectedRegion]);

  // Operational-health signals for the overview header — "what needs attention
  // now" rather than raw volume totals (which are surfaced lower on the page).
  const operationalHealth = useMemo(
    () => computeOperationalHealth(regionScopedActiveRows),
    [regionScopedActiveRows],
  );

  // Active part cases = active record-table rows whose PART field is non-blank
  // (same as unchecking (BLANK) in the record table's PART filter).
  const activePartCaseCount = useMemo(
    () =>
      activeRows.filter(
        (r) => String(r.output["Part"] ?? "").trim() !== "",
      ).length,
    [activeRows],
  );

  const overviewMetrics: MetricsGridItem[] = report
    ? [
      {
        label: "Active Part Cases",
        value: String(activePartCaseCount),
        detail: "Record table — rows with a part",
        tone: "accent",
      },
      {
        label: "Actionable & Planned",
        value: "",
        detail: "",
        customRender: () => (
          <div className="activityCustomCard">
            <div
              className="activityCol clickableCol"
              onClick={(e) => {
                e.stopPropagation();
                if (operationalHealth.actionable.count > 0) {
                  openRecordsWithFilter({ region: selectedRegion, rtplStatuses: operationalHealth.actionable.values });
                }
              }}
            >
              <span className="activityLabel">Actionable</span>
              <strong className="activityVal">{operationalHealth.actionable.count}</strong>
            </div>
            <div className="activityDivider" />
            <div
              className="activityCol clickableCol"
              onClick={(e) => {
                e.stopPropagation();
                if (operationalHealth.planned.count > 0) {
                  openRecordsWithFilter({ region: selectedRegion, rtplStatuses: operationalHealth.planned.values });
                }
              }}
            >
              <span className="activityLabel">Planned</span>
              <strong className="activityVal">{operationalHealth.planned.count}</strong>
            </div>
          </div>
        ),
        tone: "blue",
      },
      {
        label: "At-Risk Backlog",
        value: "",
        detail: "",
        customRender: () => (
          <div className="agedCustomCard">
            <div
              className="agedCol clickableCol"
              onClick={(e) => {
                e.stopPropagation();
                if (operationalHealth.aged.aged5PlusCount > 0) {
                  openRecordsWithFilter({ region: selectedRegion, wipAgings: operationalHealth.aged.aged5PlusValues });
                }
              }}
            >
              <span className="agedLabel">5+ Days</span>
              <strong className="agedVal">{operationalHealth.aged.aged5PlusCount}</strong>
            </div>
            <div className="agedDivider" />
            <div
              className="agedCol clickableCol"
              onClick={(e) => {
                e.stopPropagation();
                if (operationalHealth.aged.aged7PlusCount > 0) {
                  openRecordsWithFilter({ region: selectedRegion, wipAgings: operationalHealth.aged.aged7PlusValues });
                }
              }}
            >
              <span className="agedLabel">7+ Days</span>
              <strong className="agedVal">{operationalHealth.aged.aged7PlusCount}</strong>
            </div>
            <div className="agedDivider" />
            <div
              className="agedCol clickableCol"
              onClick={(e) => {
                e.stopPropagation();
                if (operationalHealth.aged.aged10PlusCount > 0) {
                  openRecordsWithFilter({ region: selectedRegion, wipAgings: operationalHealth.aged.aged10PlusValues });
                }
              }}
            >
              <span className="agedLabel">10+ Days</span>
              <strong className="agedVal">{operationalHealth.aged.aged10PlusCount}</strong>
            </div>
          </div>
        ),
        tone: "danger",
      },
      {
        label: "Parts Pending",
        value: "",
        detail: "",
        customRender: () => (
          <div className="partsPendingCustomCard">
            <div
              className="partsPendingCol clickableCol"
              onClick={(e) => {
                e.stopPropagation();
                if (operationalHealth.partPending.partPendingCount > 0) {
                  openRecordsWithFilter({ region: selectedRegion, rtplStatuses: operationalHealth.partPending.partPendingValues });
                }
              }}
            >
              <span className="partsPendingLabel">Part Pending</span>
              <strong className="partsPendingVal">{operationalHealth.partPending.partPendingCount}</strong>
            </div>
            <div className="partsPendingDivider" />
            <div
              className="partsPendingCol clickableCol"
              onClick={(e) => {
                e.stopPropagation();
                if (operationalHealth.partPending.partOrderPendingCount > 0) {
                  openRecordsWithFilter({ region: selectedRegion, rtplStatuses: operationalHealth.partPending.partOrderPendingValues });
                }
              }}
            >
              <span className="partsPendingLabel">Part Order Pending</span>
              <strong className="partsPendingVal">{operationalHealth.partPending.partOrderPendingCount}</strong>
            </div>
          </div>
        ),
        tone: "warn",
      },
      {
        label: "Unassigned",
        value: operationalHealth.unassigned.count,
        detail: `of ${operationalHealth.openCount} open`,
        tone: "warn",
        ...(operationalHealth.unassigned.count > 0
          ? { onClick: () => openRecordsWithFilter({ region: selectedRegion, engineers: operationalHealth.unassigned.values }) }
          : {}),
      },
    ]
    : [];

  // Tickets in the visible set whose Renderways "current status aging" is at
  // least STALE_FLEX_THRESHOLD_DAYS, worst offenders first. current_status_aging
  // may be null/undefined (e.g. unmatched rows or older uploads) — guarded here
  // so the banner simply stays empty (and hidden) in that case.
  const staleFlexRows = useMemo(
    () =>
      filteredRows
        .filter((row) => {
          const days = row.enriched?.current_status_aging;
          return days != null && days >= STALE_FLEX_THRESHOLD_DAYS;
        })
        .sort(
          (a, b) =>
            (b.enriched?.current_status_aging ?? 0) -
            (a.enriched?.current_status_aging ?? 0),
        ),
    [filteredRows],
  );
  // Filter the records table down to a single stale ticket and close the
  // details modal — the simplest reliable "jump to ticket" (reuses the search
  // filter).
  function jumpToStaleTicket(ticketId: string): void {
    if (!ticketId) {
      return;
    }
    setRecordsSearchQuery(ticketId);
    setWorkspaceView("records");
    setIsStaleModalOpen(false);
  }

  // Escalate emphasis with the unchanged-day count (tasteful, warning-palette).
  function staleSeverityClass(days: number): string {
    if (days >= STALE_FLEX_THRESHOLD_DAYS * 3) {
      return "staleSeverityHigh";
    }
    if (days >= STALE_FLEX_THRESHOLD_DAYS * 2) {
      return "staleSeverityMedium";
    }
    return "staleSeverityLow";
  }

  // Two-way scrollLeft sync between the top proxy scrollbar and the table. The
  // Records rows are a uniform 39px tall (fixed table layout + nowrap cells);
  // VirtualTbody uses this for its spacer geometry.
  const RECORDS_ROW_PX = 39;

  // equality check terminates the feedback loop: once the paired element is set
  // to this element's scrollLeft, its own onScroll sees the values already match
  // and stops — no boolean flag needed (robust to coalesced scroll events).
  function handleTableWrapScroll(event: React.UIEvent<HTMLDivElement>): void {
    if (recordsAreaRef.current) {
      recordsAreaRef.current.classList.toggle("summaryHidden", event.currentTarget.scrollTop > 10);
    }
    const proxy = recordsScrollTopRef.current;
    if (proxy && proxy.scrollLeft !== event.currentTarget.scrollLeft) {
      proxy.scrollLeft = event.currentTarget.scrollLeft;
    }
  }

  function handleTopScroll(event: React.UIEvent<HTMLDivElement>): void {
    const tableWrap = recordsTableWrapRef.current;
    if (tableWrap && tableWrap.scrollLeft !== event.currentTarget.scrollLeft) {
      tableWrap.scrollLeft = event.currentTarget.scrollLeft;
    }
  }

  if (!isSessionLoaded) {
    return <SessionLoadingScreen />;
  }

  if (!session) {
    return (
      <LoginScreen
        username={username}
        password={password}
        isBusy={isBusy}
        message={message}
        dbHealth={dbHealth}
        runtimeHealth={runtimeHealth}
        onUsernameChange={setUsername}
        onPasswordChange={setPassword}
        onSubmit={(event) => void handleLogin(event)}
      />
    );
  }

  // A vendor session must never render the main workspace — it belongs in the isolated
  // /vendor portal. Show a tiny redirect screen while the browser navigates there.
  if (session.user.role === "VENDOR_ACCESS") {
    if (typeof window !== "undefined") window.location.replace("/vendor");
    return (
      <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", color: "#6b7280", fontSize: 14 }}>
        Opening the vendor portal…
      </div>
    );
  }

  // Records scope breakdown for the header card: the active dashboard category
  // (PC / Print / Trade / ...) total within the current region scope, split into
  // Consumer vs Commercial. regionFilteredRows already has the category + region
  // filters applied (independent of ad-hoc column filters), so the total matches
  // the dashboard card that was clicked to open Records.
  const recordsScopeLabel = (() => {
    if (showClosedOnly) return "Closed Total";
    if (showPcOnly) return "PC Total";
    if (printCaseFilter === "installation") return "Print Install Total";
    if (printCaseFilter === "fix") return "Print Fix Total";
    if (printCaseFilter === "all") return "Print Total";
    if (showCissOnly) return "CISS Total";
    if (showTradeOnly) return "Trade Total";
    if (showNonWarrantyOnly) return "Non-Warranty Total";
    if (showWarrantyOnly) return "Warranty Total";
    if (showRcaOnly) return "RCA Total";
    if (showConsumerOnly) return "Consumer Total";
    if (showCommercialOnly) return "Commercial Total";
    return "Total";
  })();
  const recordsScopeTotal = regionFilteredRows.length;
  const recordsScopeConsumer = regionFilteredRows.filter(isConsumerCase).length;
  const recordsScopeCommercial = recordsScopeTotal - recordsScopeConsumer;
  const recordsScopeWarranty = regionFilteredRows.filter(isWarrantyCase).length;
  const recordsScopeTrade = recordsScopeTotal - recordsScopeWarranty;
  const recordsScopeManualPending = countManualRequiredCells(regionFilteredRows);
  // Segment mix only makes sense in the unfiltered "Total" scope; when a single
  // category is selected the rows are already just that category.
  const recordsScopeHasCategory =
    showPcOnly ||
    printCaseFilter !== null ||
    showCissOnly ||
    showTradeOnly ||
    showWarrantyOnly ||
    showNonWarrantyOnly ||
    showConsumerOnly ||
    showCommercialOnly ||
    showRcaOnly ||
    showClosedOnly;
  const recordsScopeSegmentMix = recordsScopeHasCategory
    ? null
    : [
      { key: "pc", label: "PC", count: regionFilteredRows.filter(isPcCase).length, onSelect: () => openRecordsWithFilter({ region: selectedRegion, pcOnly: true }) },
      { key: "printFix", label: "Print Fix", count: regionFilteredRows.filter(isPrintFixCase).length, onSelect: () => openRecordsWithFilter({ region: selectedRegion, printCase: "fix" }) },
      { key: "printInstall", label: "Print Install", count: regionFilteredRows.filter(isPrintInstallationCase).length, onSelect: () => openRecordsWithFilter({ region: selectedRegion, printCase: "installation" }) },
      { key: "ciss", label: "CISS", count: regionFilteredRows.filter(isCissCase).length, onSelect: () => openRecordsWithFilter({ region: selectedRegion, cissOnly: true }) },
      { key: "trade", label: "Trade", count: regionFilteredRows.filter(isTradeCase).length, onSelect: () => openRecordsWithFilter({ region: selectedRegion, tradeOnly: true }) },
    ];

  const renderDetailedRecordsTable = (tableRows: ReportRow[]) => {
    const zone = (
      <div
        className={`recordsTableZone ${isRecordsTableMaximized ? "maximized" : ""}`}
        // Full screen keeps the sidebar: the zone starts at the sidebar's live
        // width (72px collapsed, user-resized otherwise) and fills the rest.
        style={
          isRecordsTableMaximized
            ? { left: isSidebarCollapsed ? "72px" : `${sidebarWidth}px` }
            : undefined
        }
      >
        {isRecordsTableMaximized ? (
          <div className="recordsTableZoneBar" style={{ flexWrap: "wrap", gap: "10px" }}>
            <div className="recordsSearchBar recordsTableZoneSearch">
              <DebouncedSearchInput
                type="search"
                value={recordsSearchQuery}
                aria-label="Search records"
                placeholder="Search WO, case ID, trade..."
                onDebouncedChange={setRecordsSearchQuery}
              />
            </div>
            {/* Export — the header Export menu's exact handlers, so a
                full-screen export reflects the current filters/columns
                without leaving full screen. */}
            {report ? (
              <details className="exportMenuDetails" ref={fsExportDetailsRef}>
                <summary className="premiumActionBtn secondary">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: "4px" }}>
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Export
                </summary>
                <div className="exportDropdownPopover">
                  <button type="button" onClick={exportRecordsExcel}>
                    Microsoft Excel (.xlsx)
                  </button>
                  <button type="button" onClick={() => exportReport((r) => downloadReportAsExcel(r, visibleColumns))}>
                    Comma Separated (.csv)
                  </button>
                </div>
              </details>
            ) : null}
            {/* Final EOD — the exact same per-region close flow (native
                window.confirm -> closeRegionEod) as the Records toolbar and
                RegionDayStatusBar, so it works above the full-screen overlay
                (no React portal involved). REGION_ADMIN gets the same
                compact own-region control as the normal toolbar; SUPER_ADMIN
                picks the region from a dropdown. */}
            {ownRegionEod && (
              <RegionEodQuickAction
                region={ownRegionEod}
                busy={eodBusyRegionId === ownRegionEod.regionId}
                onCloseRegionEod={handleCloseRegionEod}
              />
            )}
            {(session?.user?.role === "SUPER_ADMIN" || isSpecialAccess) &&
              closableEodRegions.length > 0 && (
              <details className="exportMenuDetails" ref={fsEodDetailsRef}>
                <summary
                  className="premiumActionBtn secondary"
                  title="Freeze a region's productivity for the working day"
                >
                  Final EOD
                </summary>
                <div className="exportDropdownPopover">
                  {closableEodRegions.map((region) => (
                    <button
                      key={region.regionId}
                      type="button"
                      disabled={eodBusyRegionId === region.regionId}
                      onClick={() => handleCloseRegionEod(region.regionId, region.regionName)}
                    >
                      {eodBusyRegionId === region.regionId
                        ? "Closing…"
                        : `Final EOD — ${region.regionName}`}
                    </button>
                  ))}
                </div>
              </details>
            )}
            {/* ASP Code filter. The overview's region picker is unreachable from
                full screen, so a multi-region login (SUPER_ADMIN, or a special-access
                credential granted more than one region) had no way to narrow the
                table to one ASP without leaving full screen. Options come from
                activeRegionBreakdown, which is already scoped to what this login may
                see, so it can never offer an out-of-scope region. Unlike the overview
                picker this does NOT reset the column filters — in full screen the
                user is actively working with them, and "Clear All Filters" is
                immediately to the right if they want a reset. */}
            {aspCodeFilterOptions.length > 1 && (
              <label className="fullScreenAspFilter">
                <span className="fullScreenAspFilterLabel">ASP Code</span>
                <select
                  className="overviewRegionSelect"
                  aria-label="Filter records by ASP Code"
                  value={selectedRegion ?? ALL_REGIONS_FILTER}
                  onChange={(event) => selectRecordsAspCode(event.target.value)}
                >
                  <option value={ALL_REGIONS_FILTER}>
                    All ASP Codes ({aspCodeFilterOptions.length})
                  </option>
                  {aspCodeFilterOptions.map((entry) => (
                    <option key={entry.aspCode} value={entry.aspCode}>
                      {entry.aspCode}
                      {entry.regionName && entry.regionName !== entry.aspCode
                        ? ` — ${entry.regionName}`
                        : ""}
                      {` (${entry.count})`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {/* Single escape hatch beside Exit Full Screen: clears every
                column filter AND the search in one click, and carries the
                active-filter count the normal toolbar's summary shows. Only
                rendered while something is actually filtering the table. */}
            <button
              type="button"
              className="secondaryButton"
              style={{ marginRight: "18px" }}
              disabled={colFilters.activeFilterCount === 0 && recordsSearchQuery.trim() === ""}
              title={`${filteredRows.length} of ${regionFilteredRows.length} rows shown`}
              onClick={() => {
                colFilters.resetAll();
                setRecordsSearchQuery("");
              }}
            >
              Clear All Filters
              {colFilters.activeFilterCount > 0 ? ` (${colFilters.activeFilterCount})` : ""}
            </button>
            <button
              type="button"
              className="secondaryButton"
              onClick={() => setIsRecordsTableMaximized(false)}
              title="Exit full screen (Esc)"
            >
              ✕ Exit Full Screen
            </button>
          </div>
        ) : null}
        <div
          className="tableScrollTop"
          ref={recordsScrollTopRef}
          onScroll={handleTopScroll}
          aria-hidden="true"
        >
          <div className="tableScrollTopSpacer" ref={recordsScrollTopSpacerRef} />
        </div>
        <div
          className="tableWrap"
          ref={recordsTableWrapRef}
          onScroll={handleTableWrapScroll}
        >
          <table>
            <thead>
              <tr>
                {visibleColumns.map((column) => {
                  const isFilterable = colFilters.isFilterable(column);
                  const isFiltered = colFilters.isColumnFiltered(column);
                  const uniqueVals = colFilters.uniqueValuesMap.get(column) ?? [];

                  return (
                    <th key={column} className={tableColumnClassName(column)}>
                      {column === "RTPL status" ? "Morning status" : column}
                      {isFilterable && (
                        <ColumnFilterDropdown
                          column={column}
                          isOpen={colFilters.openColumn === column}
                          uniqueValues={uniqueVals}
                          selectedValues={colFilters.filters[column]}
                          isFiltered={isFiltered}
                          wipAgingSort={wipAgingSort}
                          onToggleValue={colFilters.toggleValue}
                          onSelectAll={colFilters.selectAll}
                          onClearAll={colFilters.clearAll}
                          onApply={colFilters.setColumnFilter}
                          onWipAgingSortChange={setWipAgingSort}
                          onOpen={colFilters.openFilterDropdown}
                          onClose={colFilters.closeFilterDropdown}
                        />
                      )}
                    </th>
                  );
                })}
                <th>Change</th>
                <th>Ops</th>
              </tr>
            </thead>
            <VirtualTbody
              rows={tableRows}
              rowPx={RECORDS_ROW_PX}
              scrollRef={recordsTableWrapRef}
              attachKey={isRecordsTableMaximized}
              colSpan={visibleColumns.length + 2}
              renderRow={(row, visibleIndex) => {
                const isEditing = editingSerialNo === row.serialNo;
                const visibleSerialNo = visibleIndex + 1;

                return (
                  <tr
                    key={row.serialNo}
                    className={
                      Object.values(row.output).includes(MANUAL_ENTRY_REQUIRED) ||
                        row.carryForward.manualFieldsMissing.length > 0
                        ? "incompleteRow"
                        : undefined
                    }
                  >
                    {visibleColumns.map((column) => {
                      // Raw Excel headers (not standard report columns) are
                      // merged into row.output by the backend and render
                      // read-only.
                      const isRawColumn = !STANDARD_COLUMN_SET.has(column);
                      const value =
                        column === "S.no"
                          ? visibleSerialNo
                          : isRawColumn
                            ? (row.output as Record<string, string | number>)[column] ?? ""
                            : isEditing
                              ? draftOutput[column]
                              : (row.output as Record<string, string | number>)[column];
                      const isManualRequired = value === MANUAL_ENTRY_REQUIRED;
                      // Both the Morning ("RTPL status") and Evening ("Evening
                      // status") columns are editable. Raw Excel columns and the
                      // identity columns are always read-only.
                      const isReadOnly =
                        isRawColumn ||
                        column === "S.no" ||
                        column === "Ticket ID";
                      const manualField = MANUAL_FIELD_BY_COLUMN[column];
                      const isCarriedForward =
                        manualField
                          ? row.carryForward.carriedForwardFields.includes(manualField)
                          : false;
                      const needsManualEntry =
                        manualField
                          ? row.carryForward.manualFieldsMissing.includes(manualField)
                          : false;

                      return (
                        <td
                          key={column}
                          className={[
                            tableColumnClassName(column),
                            isManualRequired || needsManualEntry ? "missingCell" : "",
                            isCarriedForward ? "carriedForwardCell" : "",
                          ].filter(Boolean).join(" ") || undefined}
                          title={
                            isCarriedForward
                              ? "Value carried from previous day"
                              : undefined
                          }
                        >
                          {isEditing && !isReadOnly ? (
                            column === "Evening status" || column === "RTPL status" ? (
                              <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                                <RTPLStatusDropdown
                                  value={String(draftOutput[column] ?? "")}
                                  manualEntryRequiredLabel="Entry"
                                  groups={rtplStatusGroups}
                                  onChange={(selected) => {
                                    if (selected === "Custom") {
                                      setDraftOutput((current) => ({
                                        ...current,
                                        [column]: "",
                                      }));
                                    } else {
                                      setDraftOutput((current) => ({
                                        ...current,
                                        [column]: selected,
                                      }));
                                    }
                                  }}
                                />
                                {(draftOutput[column] === "" || !rtplStatusFlatOptions.some((opt) => opt === String(draftOutput[column]))) && (
                                  <input
                                    className="cellInput"
                                    style={{ flex: 1 }}
                                    value={String(draftOutput[column] ?? "")}
                                    onChange={(event) =>
                                      setDraftOutput((current) => ({
                                        ...current,
                                        [column]: event.target.value,
                                      }))
                                    }
                                    placeholder="Enter custom status"
                                  />
                                )}
                              </div>
                            ) : column === "Engineer" ? (
                              <select
                                className="cellInput"
                                value={String(draftOutput[column] ?? "")}
                                onChange={(event) =>
                                  setDraftOutput((current) => ({
                                    ...current,
                                    [column]: event.target.value,
                                  }))
                                }
                              >
                                <option value="">Entry</option>
                                {scopedEngineersList.map(e => (
                                  <option key={e.id} value={e.engineerName}>{e.engineerName}</option>
                                ))}
                                {draftOutput[column] && draftOutput[column] !== MANUAL_ENTRY_REQUIRED && !scopedEngineersList.some(e => e.engineerName === String(draftOutput[column])) && (
                                  <option value={String(draftOutput[column])}>{String(draftOutput[column])} (Inactive/Not in list)</option>
                                )}
                              </select>
                            ) : (
                              <input
                                className="cellInput"
                                value={String(value ?? "")}
                                onChange={(event) =>
                                  setDraftOutput((current) => ({
                                    ...current,
                                    [column]: event.target.value,
                                  }))
                                }
                              />
                            )
                          ) : (
                            <span className="cellValueWrap">
                              {column === "Ticket ID" ? (
                                (() => {
                                  const ticket = String(value ?? "");
                                  const mail = woMail.get(ticket.trim().toUpperCase());
                                  return (
                                    <span style={{ whiteSpace: "nowrap" }}>
                                      <button
                                        type="button"
                                        className="ticketIdLink"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          startModalEditing(row);
                                        }}
                                        title="Click to view/edit order form"
                                      >
                                        {ticket}
                                      </button>
                                      {/* The customer has written about this case. Red when
                                          one of those messages was flagged an escalation —
                                          that is the one a coordinator should open first. */}
                                      {mail ? (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setMailTicketFilter(ticket);
                                            setWorkspaceView("customer-emails");
                                          }}
                                          title={
                                            `${mail.total} mail${mail.total === 1 ? "" : "s"} for this WO` +
                                            (mail.escalations > 0
                                              ? ` · ${mail.escalations} escalation${mail.escalations === 1 ? "" : "s"}`
                                              : "") +
                                            ` · last ${new Date(mail.lastReceivedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true })}` +
                                            " — click to read"
                                          }
                                          style={{
                                            marginLeft: 6,
                                            padding: "0 6px",
                                            borderRadius: 999,
                                            border: "1px solid",
                                            borderColor: mail.escalations > 0 ? "#fecaca" : "#bfdbfe",
                                            background: mail.escalations > 0 ? "#fef2f2" : "#eff6ff",
                                            color: mail.escalations > 0 ? "#991b1b" : "#1d4ed8",
                                            fontSize: 10.5,
                                            fontWeight: 700,
                                            lineHeight: "16px",
                                            cursor: "pointer",
                                            verticalAlign: "middle",
                                          }}
                                        >
                                          ✉ {mail.total}
                                        </button>
                                      ) : null}
                                      {/* FieldEZ's SLA for this call, on its own line: the
                                          countdown ticking off a shared clock and the
                                          deadline it is counting to. Beside the work order
                                          the two together pushed the Case ID column off the
                                          screen. */}
                                      <SlaCell sla={fieldezSla.byTicket.get(slaTicketKey(ticket))} />
                                    </span>
                                  );
                                })()
                              ) : column === "Part" ? (
                                // The backend joins the received (RCV_SPARE) part
                                // descriptions with " / " and appends a muted
                                // in-transit / awaiting marker. Split the marker
                                // out so it renders as a muted secondary hint.
                                (() => {
                                  const partText = String(value ?? "");
                                  const [mainRaw, transit] = partText.split("  ⏳ ");
                                  const main = mainRaw ?? "";
                                  const isAwaiting = main === "Awaiting parts";
                                  return (
                                    <span>
                                      {main ? (
                                        <span style={isAwaiting ? { opacity: 0.6, fontStyle: "italic" } : undefined}>
                                          {main}
                                        </span>
                                      ) : null}
                                      {transit ? (
                                        <span style={{ opacity: 0.6, marginLeft: main ? 6 : 0, whiteSpace: "nowrap" }}>
                                          ⏳ {transit}
                                        </span>
                                      ) : null}
                                    </span>
                                  );
                                })()
                              ) : (
                                <span>
                                  {value === MANUAL_ENTRY_REQUIRED
                                    ? "Entry"
                                    : column === "Work Location"
                                      ? ASP_CODE_REGION_MAP[String(value ?? "").trim()] ?? String(value ?? "")
                                      : String(value ?? "")}
                                </span>
                              )}
                              {isCarriedForward ? (
                                <span className="cellCarryFlag">Carried</span>
                              ) : null}
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td className="changeCell">
                      <ChangeTypeBadge comparison={row.comparison} />
                    </td>
                    <td className="opsCell">
                      <CarryForwardBadge
                        carryForward={row.carryForward}
                        output={row.output}
                      />
                      {row.carryForward.manualFieldsMissing.length > 0 ? (
                        <span
                          className="manualCount"
                          title={`Manual entry required: ${formatFieldList(row.carryForward.manualFieldsMissing)}`}
                        >
                          {row.carryForward.manualFieldsMissing.length}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                );
              }}
            />
          </table>
        </div>
      </div>
    );

    // Full screen must escape the records panel: ancestors with backdrop-filter
    // (the glassy cards) hijack position:fixed, so inset:0 was filling the card
    // instead of the viewport — visible as wide gaps around the "full screen".
    // Portaling to <body> makes the viewport the containing block again.
    if (isRecordsTableMaximized && typeof document !== "undefined") {
      return createPortal(zone, document.body);
    }
    return zone;
  };

  return (
    <div className="dashboardLayout">
      <aside
        className={`appSidebar ${isSidebarCollapsed ? "collapsed" : ""} ${isResizing ? "resizing" : ""}`}
        style={{ width: isSidebarCollapsed ? "72px" : `${sidebarWidth}px` }}
      >
        <button
          type="button"
          className="sidebarCollapseToggle"
          onClick={() => {
            const nextCollapsed = !isSidebarCollapsed;
            setIsSidebarCollapsed(nextCollapsed);
            try {
              window.localStorage.setItem("opencall.sidebarCollapsed", String(nextCollapsed));
            } catch {}
          }}
          aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isSidebarCollapsed ? (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
          )}
        </button>
        <div
          className="sidebarResizeHandle"
          onMouseDown={(e) => {
            e.preventDefault();
            setIsResizing(true);
          }}
        />
        <div className="sidebarBrand">
          <div className="sidebarLogo" aria-hidden="true" style={{ background: "none", boxShadow: "none" }}>
            <img src={logoIcon.src} alt="R" style={{ width: "38px", height: "38px", objectFit: "contain" }} />
          </div>
          <span className="sidebarTitle">Renderways</span>
        </div>

        <div className="sidebarMenu">
          <div className="sidebarSection">Dashboards</div>

          {canSeeSection("overview") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "overview" ? "active" : ""}`}
            onClick={() => setWorkspaceView("overview")}
          >
            <span className="sidebarIcon">
              <LayoutGrid size={18} strokeWidth={2} /> <span className="sidebarText">Overview</span>
            </span>
          </button>
          )}

          {canSeeSection("closed-calls") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "closed-calls" ? "active" : ""}`}
            onClick={() => setWorkspaceView("closed-calls")}
          >
            <span className="sidebarIcon">
              <FolderCheck size={18} strokeWidth={2} /> <span className="sidebarText">Closed Calls</span>
            </span>
            {overallClosedCount > 0 && (
              <span
                className="sidebarBadge"
                style={{ background: "#dcfce7", color: "#15803d" }}
                title={`${formatNumber(closedInPeriodCount)} closed in the period the Closed Calls page is showing · ${formatNumber(overallClosedCount)} closed all time`}
              >
                {formatNumber(closedInPeriodCount)}
                <small style={{ opacity: 0.7, fontWeight: 500 }}> / {formatNumber(overallClosedCount)}</small>
              </span>
            )}
          </button>
          )}

          {canSeeSection("rtpl-dashboard") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "rtpl-dashboard" ? "active" : ""}`}
            onClick={() => setWorkspaceView("rtpl-dashboard")}
          >
            <span className="sidebarIcon">
              <LineChart size={18} strokeWidth={2} /> <span className="sidebarText">RTPL Dashboard</span>
            </span>
          </button>
          )}

          {canSeeSection("rtpl") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "rtpl" ? "active" : ""}`}
            onClick={() => setWorkspaceView("rtpl")}
          >
            <span className="sidebarIcon">
              <Activity size={18} strokeWidth={2} /> <span className="sidebarText">BOD & EOD Status</span>
            </span>
          </button>
          )}

          {canSeeSection("sla-tat") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "sla-tat" ? "active" : ""}`}
            onClick={() => setWorkspaceView("sla-tat")}
          >
            <span className="sidebarIcon">
              <Timer size={18} strokeWidth={2} /> <span className="sidebarText">SLA TaT</span>
            </span>
          </button>
          )}

          {canSeeSection("pivot") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "pivot" ? "active" : ""}`}
            onClick={() => setWorkspaceView("pivot")}
          >
            <span className="sidebarIcon">
              <Layers size={18} strokeWidth={2} /> <span className="sidebarText">RTPL pivot</span>
            </span>
          </button>
          )}

          {canSeeSection("tn-view-status") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "tn-view-status" ? "active" : ""}`}
            onClick={() => setWorkspaceView("tn-view-status")}
          >
            <span className="sidebarIcon">
              <MapIcon size={18} strokeWidth={2} /> <span className="sidebarText">TN VIEW Status</span>
            </span>
          </button>
          )}

          {canSeeSection("flex") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "flex" ? "active" : ""}`}
            onClick={() => setWorkspaceView("flex")}
          >
            <span className="sidebarIcon">
              <Zap size={18} strokeWidth={2} /> <span className="sidebarText">Flex Dashboard</span>
            </span>
          </button>
          )}

          {canSeeSection("flex-eod-bod") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "flex-eod-bod" ? "active" : ""}`}
            onClick={() => setWorkspaceView("flex-eod-bod")}
          >
            <span className="sidebarIcon">
              <TrendingUp size={18} strokeWidth={2} /> <span className="sidebarText">Flex EOD & BOD</span>
            </span>
          </button>
          )}

          {(canSeeSection("records") ||
            canSeeSection("productivity") ||
            (!isSpecialAccess && canSeeSection("warranty")) ||
            (!isSpecialAccess && canSeeSection("renewal-pipeline")) ||
            (!isSpecialAccess && canSeeSection("customer-check-status")) ||
            (session.user.role === "SUPER_ADMIN" && !isSpecialAccess) ||
            (isSpecialAccess && (canSeeSection("parts-catalog") || canSeeSection("quotations") || canSeeSection("delivery-challans")))) && (
            <div className="sidebarSection">Data & Operations</div>
          )}

          {canSeeSection("records") && (
          <button
            type="button"
            className={`sidebarItem ${workspaceView === "records" ? "active" : ""}`}
            disabled={!report}
            onClick={() => setWorkspaceView("records")}
          >
            <span className="sidebarIcon">
              <Table size={18} strokeWidth={2} /> <span className="sidebarText">Open Call Report</span>
            </span>
            {report && incompleteCellCount > 0 && (
              <span className="sidebarBadge">{incompleteCellCount}</span>
            )}
          </button>
          )}

          {/* Parts Catalog — SUPER_ADMIN always; a special-access login only when the
              "parts-catalog" section is granted. Region admins do not see it. */}
          {((!isSpecialAccess && session.user.role === "SUPER_ADMIN") ||
            (isSpecialAccess && canSeeSection("parts-catalog"))) && (
            <button
              type="button"
              className={`sidebarItem ${workspaceView === "parts-catalog" ? "active" : ""}`}
              onClick={() => setWorkspaceView("parts-catalog")}
            >
              <span className="sidebarIcon">
                <Wrench size={18} strokeWidth={2} /> <span className="sidebarText">Parts Catalog</span>
              </span>
            </button>
          )}

          {/* Quotations — SUPER_ADMIN always; a special-access login only when the
              "quotations" section is granted. Region admins do not see it. */}
          {((!isSpecialAccess && session.user.role === "SUPER_ADMIN") ||
            (isSpecialAccess && canSeeSection("quotations"))) && (
            <button
              type="button"
              className={`sidebarItem ${workspaceView === "quotations" ? "active" : ""}`}
              onClick={() => setWorkspaceView("quotations")}
            >
              <span className="sidebarIcon">
                <FileText size={18} strokeWidth={2} /> <span className="sidebarText">Quotations</span>
              </span>
            </button>
          )}

          {/* Delivery Challan — directly below Quotations and seen by the same rule, with
              a key of its own: SUPER_ADMIN always; a special-access login only when the
              "delivery-challans" section is granted. Region admins do not see it. */}
          {canSeeDeliveryChallans({ role: session.user.role, isSpecialAccess, canSeeSection }) && (
            <button
              type="button"
              className={`sidebarItem ${workspaceView === "delivery-challans" ? "active" : ""}`}
              onClick={() => setWorkspaceView("delivery-challans")}
            >
              <span className="sidebarIcon">
                <Truck size={18} strokeWidth={2} /> <span className="sidebarText">Delivery Challan</span>
              </span>
            </button>
          )}

          {((isSpecialAccess && canSeeSection("productivity")) ||
            (!isSpecialAccess &&
              canSeeSection("productivity") &&
              (session.user.role === "SUPER_ADMIN" ||
                (selectedRegion && selectedRegion !== "ALL" && regionKpiMetrics)))) && (
            <button
              type="button"
              className={`sidebarItem ${workspaceView === "productivity" ? "active" : ""}`}
              onClick={() => setWorkspaceView("productivity")}
            >
              <span className="sidebarIcon">
                <Users size={18} strokeWidth={2} /> <span className="sidebarText">Engineer Productivity</span>
              </span>
            </button>
          )}

          {/* Next to Engineer Productivity: both are about the engineers rather
              than the calls. The board used to live only at its own /admin/tracking
              URL, which you had to already know about. */}
          {canSeeSection("live-tracking") &&
            (session.user.role === "SUPER_ADMIN" || session.user.role === "REGION_ADMIN") && (
            <button
              type="button"
              className={`sidebarItem ${workspaceView === "live-tracking" ? "active" : ""}`}
              onClick={() => setWorkspaceView("live-tracking")}
            >
              <span className="sidebarIcon">
                <MapPin size={18} strokeWidth={2} /> <span className="sidebarText">Live Tracking</span>
              </span>
            </button>
          )}

          {/* Camera Monitoring — SUPER_ADMIN only, below Live Tracking until the office
              says where it belongs. Not a special-access section. */}
          {isSuperAdmin && (
            <button
              type="button"
              className={`sidebarItem ${workspaceView === "camera-monitoring" ? "active" : ""}`}
              onClick={() => setWorkspaceView("camera-monitoring")}
            >
              <span className="sidebarIcon">
                <Cctv size={18} strokeWidth={2} /> <span className="sidebarText">Camera Monitoring</span>
              </span>
            </button>
          )}

          {(session.user.role === "SUPER_ADMIN" || session.user.role === "REGION_ADMIN") && (
            <button
              type="button"
              className={`sidebarItem ${workspaceView === "admin-engineers" ? "active" : ""}`}
              onClick={() => setWorkspaceView("admin-engineers")}
            >
              <span className="sidebarIcon">
                <UserPlus size={18} strokeWidth={2} /> <span className="sidebarText">Add Engineers</span>
              </span>
            </button>
          )}

          {(session.user.role === "SUPER_ADMIN" ||
            session.user.role === "REGION_ADMIN") &&
            canSeeSection("warranty") && (
              <button
                type="button"
                className={`sidebarItem ${workspaceView === "warranty" ? "active" : ""}`}
                onClick={() => setWorkspaceView("warranty")}
              >
                <span className="sidebarIcon">
                  <ShieldCheck size={18} strokeWidth={2} /> <span className="sidebarText">Warranty Lookup</span>
                </span>
              </button>
            )}

          {/* Customer Emails — mail arriving in the region mailboxes, matched to a call.
              Read-only: nothing is ever sent from this screen. */}
          {(session.user.role === "SUPER_ADMIN" ||
            session.user.role === "REGION_ADMIN") &&
            canSeeSection("customer-emails") && (
              <button
                type="button"
                className={`sidebarItem ${workspaceView === "customer-emails" ? "active" : ""}`}
                onClick={() => {
                  setMailTicketFilter(null);
                  setWorkspaceView("customer-emails");
                }}
              >
                <span className="sidebarIcon">
                  <ScrollText size={18} strokeWidth={2} /> <span className="sidebarText">Customer Emails</span>
                </span>
              </button>
            )}

          {/* Renewal Pipeline — AMC leads derived from the warranty data we already have.
              Same audience as Warranty Lookup; the API region-scopes what a REGION_ADMIN
              sees. Its own section (not inside Warranty Lookup) because this is sales
              follow-up work, not a warranty check. */}
          {(session.user.role === "SUPER_ADMIN" ||
            session.user.role === "REGION_ADMIN") &&
            canSeeSection("renewal-pipeline") && (
              <button
                type="button"
                className={`sidebarItem ${workspaceView === "renewal-pipeline" ? "active" : ""}`}
                onClick={() => setWorkspaceView("renewal-pipeline")}
              >
                <span className="sidebarIcon">
                  <RefreshCw size={18} strokeWidth={2} /> <span className="sidebarText">Renewal Pipeline</span>
                </span>
              </button>
            )}

          {/* Customer Check Status — look a call up and see its full status. Read only; the
              API limits a REGION_ADMIN to their own regions. */}
          {(session.user.role === "SUPER_ADMIN" ||
            session.user.role === "REGION_ADMIN") &&
            canSeeSection("customer-check-status") && (
              <button
                type="button"
                className={`sidebarItem ${workspaceView === "customer-check-status" ? "active" : ""}`}
                onClick={() => setWorkspaceView("customer-check-status")}
              >
                <span className="sidebarIcon">
                  <UserSearch size={18} strokeWidth={2} /> <span className="sidebarText">Customer Check Status</span>
                </span>
              </button>
            )}

          {session.user.role === "SUPER_ADMIN" && (
            <button
              type="button"
              className={`sidebarItem ${workspaceView === "admin-rtpl-statuses" ? "active" : ""}`}
              onClick={() => setWorkspaceView("admin-rtpl-statuses")}
            >
              <span className="sidebarIcon">
                <Tag size={18} strokeWidth={2} /> <span className="sidebarText">RTPL Statuses</span>
              </span>
            </button>
          )}

          {session.user.role === "SUPER_ADMIN" && (
            <button
              type="button"
              className={`sidebarItem ${workspaceView === "vendor-dashboard" ? "active" : ""}`}
              onClick={() => setWorkspaceView("vendor-dashboard")}
            >
              <span className="sidebarIcon">
                <Users size={18} strokeWidth={2} /> <span className="sidebarText">Vendor Dashboard</span>
              </span>
            </button>
          )}

          {/* Reports — every report in one place (Petrol, Engineer Productivity,
              Attendance, Pay, All-in-One). SUPER_ADMIN only: it carries Payroll's
              salary figures. Read-only; the screens they came from are unchanged. */}
          {isSuperAdmin && (
            <>
              <div className="sidebarSection">Reports</div>
              <button
                type="button"
                className={`sidebarItem ${workspaceView === "reports" ? "active" : ""}`}
                onClick={() => setWorkspaceView("reports")}
              >
                <span className="sidebarIcon">
                  <FileSpreadsheet size={18} strokeWidth={2} /> <span className="sidebarText">Reports</span>
                </span>
              </button>
            </>
          )}

          <div className="sidebarSection">Utilities & System</div>

          {(session.user.role === "SUPER_ADMIN" || session.user.role === "REGION_ADMIN") && (
            <button
              type="button"
              className="sidebarItem"
              onClick={() => setIsUploadDrawerOpen(true)}
            >
              <span className="sidebarIcon">
                <Upload size={18} strokeWidth={2} /> <span className="sidebarText">Upload Files</span>
              </span>
            </button>
          )}

          {/* Hidden for special access: /report-history is user-only, so this
              panel could only ever open empty. The "Report day" picker above the
              workspace is their equivalent, and it actually works. */}
          {!isSpecialAccess && (
          <button
            type="button"
            className="sidebarItem"
            onClick={() => setIsHistoryPanelOpen(true)}
          >
            <span className="sidebarIcon">
              <ScrollText size={18} strokeWidth={2} /> <span className="sidebarText">History Logs</span>
            </span>
          </button>
          )}

          <button
            type="button"
            className="sidebarItem"
            onClick={() => void handleRefreshWorkspace()}
            disabled={isBusy}
          >
            <span className="sidebarIcon">
              <RefreshCw size={18} strokeWidth={2} /> <span className="sidebarText">Refresh Workspace</span>
            </span>
          </button>



          <button
            type="button"
            className="sidebarItem danger"
            onClick={handleLogout}
          >
            <span className="sidebarIcon">
              <LogOut size={18} strokeWidth={2} /> <span className="sidebarText">Log Out</span>
            </span>
          </button>
        </div>
      </aside>

      <main className="mainLayoutContent">
        <AppHeader
          workspaceView={workspaceView}
          hasReport={Boolean(report)}
          hasBatches={canUseBatches}
          isBusy={isBusy}
          dbHealth={dbHealth}
          runtimeHealth={runtimeHealth}
          session={session}
          onWorkspaceViewChange={setWorkspaceView}
          onRefreshHealth={() => void handleRefreshWorkspace()}
          onOpenUpload={() => setIsUploadDrawerOpen(true)}
          onOpenHistory={() => setIsHistoryPanelOpen(true)}
          onGenerateReport={() => void handleGenerate()}
          onExportXlsx={exportRecordsExcel}
          onExportCsv={() => exportReport((r) => downloadReportAsExcel(r, visibleColumns))}
          onLogout={handleLogout}
          scopeRegions={specialAccessRegionNames}
        />

        <div className="pageContent">
          {/* Day picker for special-access logins. The history panel is driven by
              /report-history (user-only), so these credentials previously had no
              way to look at — let alone correct — any day but the current one.
              Choosing a past day pins the whole workspace to it and suspends the
              60s auto-refresh, so a background reload cannot drag the user back to
              today mid-correction. */}
          {isSpecialAccess && specialAccessDates.length > 0 && (
            <div
              className="specialAccessDateBar"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                flexWrap: "wrap",
                padding: "10px 14px",
                marginBottom: "16px",
                borderRadius: "10px",
                border: specialAccessDate ? "1px solid #fed7aa" : "1px solid #e5e7eb",
                background: specialAccessDate ? "#fffbeb" : "#f9fafb",
              }}
            >
              <label
                style={{ display: "flex", alignItems: "center", gap: "8px", margin: 0 }}
              >
                <span style={{ fontSize: "12px", fontWeight: 800, color: "#374151" }}>
                  Report day
                </span>
                <select
                  className="overviewRegionSelect"
                  aria-label="Select report day"
                  value={specialAccessDate}
                  onChange={(event) => setSpecialAccessDate(event.target.value)}
                >
                  <option value="">Latest (live)</option>
                  {specialAccessDates.map((date) => (
                    <option key={date} value={date}>
                      {date}
                    </option>
                  ))}
                </select>
              </label>
              {specialAccessDate ? (
                <>
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "#b45309" }}>
                    Viewing a past day — auto-refresh is paused. Edits save
                    normally, but a Final EOD already closed for that day keeps
                    its frozen figures.
                  </span>
                  <button
                    type="button"
                    className="secondaryButton"
                    onClick={() => setSpecialAccessDate("")}
                  >
                    Back to latest
                  </button>
                </>
              ) : (
                <span style={{ fontSize: "12px", color: "#6b7280" }}>
                  {report?.reportDate
                    ? `Live — showing ${report.reportDate}, refreshing every minute.`
                    : "Live — refreshing every minute."}
                </span>
              )}
            </div>
          )}
          <UploadDrawer
            isOpen={isUploadDrawerOpen}
            isBusy={isBusy}
            files={files}
            fileFields={FILE_FIELDS}
            regionOptions={isSuperAdmin ? uploadRegionOptions : undefined}
            selectedRegionId={uploadRegionId}
            lockedRegionName={
              sessionRole === "REGION_ADMIN"
                ? uploadRegionOptions[0]?.name ?? "your region"
                : null
            }
            onRegionChange={setUploadRegionId}
            onClose={() => setIsUploadDrawerOpen(false)}
            onSubmit={(event) => void handleUpload(event)}
            onFileChange={(field, selectedFiles) => {
              setFiles((current) => ({
                ...current,
                [field]: selectedFiles,
              }));
            }}
          />

          <HistoryDrawer
            isOpen={isHistoryPanelOpen}
            sessions={historySessions}
            onClose={() => setIsHistoryPanelOpen(false)}
            onOpen={handleHistoryOpen}
            onRename={handleHistoryRename}
            onDelete={handleHistoryDelete}
          />

          {message ? <div className="alert">{message}</div> : null}

          <section className={`workspace ${workspaceView === "records" ? "recordsMode" : "overviewMode"}`}>
            <section className="mainGrid">
              {/* Warranty lookup works straight off an uploaded file — no generated report needed. */}
              {workspaceView === "warranty" ? (
                <section className="panel reportPanel">
                  <WarrantyLookupManager />
                </section>
              ) : null}

              {/* Vendor Dashboard — SUPER_ADMIN only, its own section (case assignment +
                  monitoring), deliberately separate from the Records Table. */}
              {workspaceView === "vendor-dashboard" && isSuperAdmin ? (
                <section className="panel reportPanel">
                  <VendorDashboard token={session.token} report={report} />
                </section>
              ) : null}

              {/* Parts Catalog has its own data (independent of a generated report). */}
              {workspaceView === "parts-catalog" ? (
                <section className="panel reportPanel">
                  <PartsCatalogPage
                    token={session.token}
                    canManage={!isSpecialAccess && session.user.role === "SUPER_ADMIN"}
                  />
                </section>
              ) : null}

              {/* Quotations — its own data (independent of a generated report).
                  `minWidth: 0` for the same reason as Renewal Pipeline and Customer Emails
                  below: `.panel` is a grid item of `.mainGrid` and so defaults to
                  `min-width: auto`, which refuses to shrink below its content. The
                  quotations table grew past a laptop's width when the Email column was
                  added, and without this the panel pushes past its grid track and
                  `.mainLayoutContent` — which wraps the page header — scrolls sideways
                  instead of the table's own scroll container. That is why the title
                  scrolled out of view and the sticky actions column stuck to nothing. */}
              {workspaceView === "quotations" ? (
                <section className="panel reportPanel" style={{ minWidth: 0 }}>
                  <QuotationsPage
                    token={session.token}
                    onOpenMail={(ticketId) => {
                      setMailTicketFilter(ticketId);
                      setWorkspaceView("customer-emails");
                    }}
                  />
                </section>
              ) : null}

              {/* Delivery Challan — its own data like Quotations above, and `minWidth: 0`
                  for the same reason. Shown only to whoever has the sidebar entry, so a
                  view remembered from another login on this browser opens nothing. */}
              {workspaceView === "delivery-challans" &&
              canSeeDeliveryChallans({ role: session.user.role, isSpecialAccess, canSeeSection }) ? (
                <section className="panel reportPanel" style={{ minWidth: 0 }}>
                  <DeliveryChallansPage
                    token={session.token}
                    canEditBranches={!isSpecialAccess && session.user.role === "SUPER_ADMIN"}
                  />
                </section>
              ) : null}

              {/* Renewal Pipeline — derived from the warranty cache, so like Warranty
                  Lookup it needs no generated report.
                  `minWidth: 0` is required and is deliberately inline (NOT a `.panel` rule
                  in globals.css, which would change every other panel in the app): `.panel`
                  is a grid item of `.mainGrid` and defaults to `min-width: auto`, so it
                  refuses to shrink below its content. The renewal table is the widest in
                  the app, so without this the panel grows past its grid track and
                  `.mainLayoutContent` — which wraps the header too — scrolls sideways
                  instead of the table's own scroll container. */}
              {/* Customer Emails — its own data, no generated report needed. */}
              {workspaceView === "customer-emails" ? (
                <section className="panel reportPanel" style={{ minWidth: 0 }}>
                  <CustomerEmailsPage
                    token={session.token}
                    {...(mailTicketFilter ? { ticketFilter: mailTicketFilter } : {})}
                    onClearTicketFilter={() => setMailTicketFilter(null)}
                  />
                </section>
              ) : null}

              {workspaceView === "renewal-pipeline" ? (
                <section className="panel reportPanel" style={{ minWidth: 0 }}>
                  <RenewalPipelinePage
                    token={session.token}
                    canSync={!isSpecialAccess && session.user.role === "SUPER_ADMIN"}
                  />
                </section>
              ) : null}

              {workspaceView === "customer-check-status" ? (
                <section className="panel reportPanel" style={{ minWidth: 0 }}>
                  <CustomerCheckStatusPage token={session.token} seesAllRegions={isSuperAdmin} />
                </section>
              ) : null}

              {/* The board reads Payroll, not the daily call report, so it sits
                  outside the report gate below — a failed or unselected report
                  must not take live tracking down with it. */}
              {workspaceView === "live-tracking" ? (
                <section className="panel reportPanel" style={{ minWidth: 0 }}>
                  {/* The board, and the KM Report as its second tab. */}
                  <LiveTrackingSection token={session.token} />
                </section>
              ) : null}

              {/* Camera Monitoring — SUPER_ADMIN only, like its sidebar entry, so a view
                  remembered from another login on this browser opens nothing. */}
              {workspaceView === "camera-monitoring" && isSuperAdmin ? (
                <section className="panel reportPanel" style={{ minWidth: 0 }}>
                  <CameraMonitoringPage />
                </section>
              ) : null}

              {/* Reports — SUPER_ADMIN only, like its sidebar entry. */}
              {workspaceView === "reports" && isSuperAdmin ? (
                <section style={{ minWidth: 0 }}>
                  <ReportsPage token={session.token} />
                </section>
              ) : null}

              {report &&
              workspaceView !== "warranty" &&
              workspaceView !== "renewal-pipeline" &&
              workspaceView !== "customer-check-status" &&
              workspaceView !== "customer-emails" &&
              workspaceView !== "parts-catalog" &&
              workspaceView !== "quotations" &&
              workspaceView !== "delivery-challans" &&
              workspaceView !== "live-tracking" &&
              workspaceView !== "camera-monitoring" &&
              workspaceView !== "reports" ? (
                <section className="panel reportPanel">
                  <div className="overviewReportContent">
                    {workspaceView === "overview" && (
                      <>
                        <div className="sectionHeader">
                          <div className="overviewRegionPicker">
                            {session?.user?.role === "REGION_ADMIN" ? (
                              <h2>{report.regionBreakdown[0]?.regionName ?? "My Region"}</h2>
                            ) : (
                              <select
                                className="overviewRegionSelect"
                                aria-label="Select region"
                                value={selectedRegion ?? "ALL"}
                                onChange={(event) => selectOverviewRegion(event.target.value)}
                              >
                                <option value="ALL">All Regions</option>
                                {activeRegionBreakdown
                                  .filter((entry) => entry.count > 0)
                                  .map((entry) => (
                                    <option key={entry.aspCode || entry.regionName} value={entry.aspCode}>
                                      {entry.regionName}
                                    </option>
                                  ))}
                              </select>
                            )}
                          </div>
                          <MetricsGrid items={overviewMetrics} />
                        </div>

                        {staleFlexRows.length > 0 ? (
                          <div className="staleFlexBanner" role="status" style={{ borderLeft: "4px solid #f59e0b", padding: "10px 14px", background: "#fffbeb", borderRadius: "10px", border: "1px solid #fef3c7", marginBottom: "20px" }}>
                            <div className="staleFlexBannerHeader" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                              <p className="staleFlexBannerSummary" style={{ margin: 0, fontSize: "12px", fontWeight: "800", color: "#b45309" }}>
                                ⚠ Status Aging Summary
                              </p>
                              <button
                                type="button"
                                className="staleFlexToggle"
                                style={{
                                  fontSize: "11px",
                                  fontWeight: "700",
                                  padding: "3px 8px",
                                  borderRadius: "6px",
                                  border: "1px solid #d97706",
                                  color: "#d97706",
                                  background: "#ffffff",
                                  cursor: "pointer"
                                }}
                                onClick={() => setIsStaleModalOpen(true)}
                              >
                                View Detailed List
                              </button>
                            </div>
                            <div className="staleAgingGrid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
                              <div
                                style={{
                                  background: "#ffffff",
                                  border: "1px solid #fde68a",
                                  borderRadius: "8px",
                                  padding: "8px 10px",
                                  textAlign: "center",
                                  cursor: "pointer",
                                  transition: "transform 0.2s"
                                }}
                                onClick={() => {
                                  const ticketIds = staleFlexRows
                                    .filter((r) => (r.enriched?.current_status_aging ?? 0) >= 2)
                                    .map((r) => String(r.output["Ticket ID"] ?? "").trim())
                                    .filter(Boolean);
                                  openRecordsWithFilter({ ticketIds });
                                }}
                                title="Click to filter table to 2+ days aging"
                              >
                                <div style={{ fontSize: "10px", fontWeight: "700", color: "#6b7280", textTransform: "uppercase" }}>2+ Days</div>
                                <div style={{ fontSize: "20px", fontWeight: "900", color: "#d97706", marginTop: "2px" }}>
                                  {staleFlexRows.filter((r) => (r.enriched?.current_status_aging ?? 0) >= 2).length}
                                </div>
                              </div>
                              <div
                                style={{
                                  background: "#ffffff",
                                  border: "1px solid #fde68a",
                                  borderRadius: "8px",
                                  padding: "8px 10px",
                                  textAlign: "center",
                                  cursor: "pointer",
                                  transition: "transform 0.2s"
                                }}
                                onClick={() => {
                                  const ticketIds = staleFlexRows
                                    .filter((r) => (r.enriched?.current_status_aging ?? 0) >= 6)
                                    .map((r) => String(r.output["Ticket ID"] ?? "").trim())
                                    .filter(Boolean);
                                  openRecordsWithFilter({ ticketIds });
                                }}
                                title="Click to filter table to 6+ days aging"
                              >
                                <div style={{ fontSize: "10px", fontWeight: "700", color: "#6b7280", textTransform: "uppercase" }}>6+ Days</div>
                                <div style={{ fontSize: "20px", fontWeight: "900", color: "#d97706", marginTop: "2px" }}>
                                  {staleFlexRows.filter((r) => (r.enriched?.current_status_aging ?? 0) >= 6).length}
                                </div>
                              </div>
                              <div
                                style={{
                                  background: "#ffffff",
                                  border: "1px solid #fca5a5",
                                  borderRadius: "8px",
                                  padding: "8px 10px",
                                  textAlign: "center",
                                  cursor: "pointer",
                                  transition: "transform 0.2s"
                                }}
                                onClick={() => {
                                  const ticketIds = staleFlexRows
                                    .filter((r) => (r.enriched?.current_status_aging ?? 0) >= 25)
                                    .map((r) => String(r.output["Ticket ID"] ?? "").trim())
                                    .filter(Boolean);
                                  openRecordsWithFilter({ ticketIds });
                                }}
                                title="Click to filter table to 25+ days aging"
                              >
                                <div style={{ fontSize: "10px", fontWeight: "700", color: "#dc2626", textTransform: "uppercase" }}>25+ Days</div>
                                <div style={{ fontSize: "20px", fontWeight: "900", color: "#dc2626", marginTop: "2px" }}>
                                  {staleFlexRows.filter((r) => (r.enriched?.current_status_aging ?? 0) >= 25).length}
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : null}

                        <OverviewCharts
                          report={report}
                          activeRows={activeRows}
                          overallStats={overallStats}
                          selectedRegion={selectedRegion}
                        />
                        {showCaseTypeOverview && (
                          <CaseTypeCards
                            printInstallationRows={printInstallationRows}
                            cissRows={cissRows}
                            printFixRows={printFixRows}
                            pcRows={pcRows}
                            tradeRows={tradeRows}
                            rcaRows={rcaRows}
                            printCaseFilter={printCaseFilter}
                            showCissOnly={showCissOnly}
                            showTradeOnly={showTradeOnly}
                            showRcaOnly={showRcaOnly}
                            caseTypeRegionBreakdown={caseTypeRegionBreakdown}
                            openRecordsWithFilter={openRecordsWithFilter}
                          />
                        )}

                        {showCustomerSegmentSplit && (
                          <CustomerSegmentCards
                            showConsumerOnly={showConsumerOnly}
                            consumerRows={consumerRows}
                            showCommercialOnly={showCommercialOnly}
                            commercialRows={commercialRows}
                            showWarrantyOnly={showWarrantyOnly}
                            warrantyRows={warrantyRows}
                            showNonWarrantyOnly={showNonWarrantyOnly}
                            nonWarrantyRows={nonWarrantyRows}
                            caseTypeRegionBreakdown={caseTypeRegionBreakdown}
                            incompleteCellCount={incompleteCellCount}
                            openRecordsWithFilter={openRecordsWithFilter}
                          />
                        )}
                      </>
                    )}



                    {workspaceView === "rtpl-dashboard" && (
                      <RegionBreakdown
                        canShowAllRegions={session?.user?.role !== "REGION_ADMIN"}
                        overallStats={overallStats}
                        activeRegionBreakdown={activeRegionBreakdown}
                        selectedRegion={selectedRegion}
                        selectedWoOtcCode={selectedWoOtcCode}
                        showConsumerOnly={showConsumerOnly}
                        showCommercialOnly={showCommercialOnly}
                        showWarrantyOnly={showWarrantyOnly}
                        showNonWarrantyOnly={showNonWarrantyOnly}
                        showPcOnly={showPcOnly}
                        showCissOnly={showCissOnly}
                        showRcaOnly={showRcaOnly}
                        printCaseFilter={printCaseFilter}
                        openRecordsWithFilter={openRecordsWithFilter}
                        onShowAllRegions={onShowAllRegions}
                      />
                    )}

                    {workspaceView === "rtpl" && (
                      <RTPLDashboard
                        rtplAnalyticsDate={rtplAnalyticsDate}
                        setRtplAnalyticsDate={setRtplAnalyticsDate}
                        rtplAnalyticsRows={rtplAnalyticsRows}
                        rtplCaseScopeOptions={rtplCaseScopeOptions}
                        selectedRtplCaseScope={selectedRtplCaseScope}
                        setSelectedRtplCaseScope={setSelectedRtplCaseScope}
                        rtplRegionOptions={rtplRegionOptions}
                        selectedRtplRegion={selectedRtplRegion}
                        setSelectedRtplRegion={setSelectedRtplRegion}
                        rtplTimeCards={rtplTimeCards}
                        selectedRtplTimeCard={selectedRtplTimeCard}
                        openRtplCheckpointModal={openRtplCheckpointModal}
                        openRecordsWithFilter={openRecordsWithFilter}
                        bodFixedTime={bodFixedTime}
                        bodSnapshot={bodSnapshot}
                        onFixBod={handleFixBod}
                        onDownloadBodEod={handleDownloadBodEod}
                        loading={rtplDayLoading}
                      />
                    )}

                    {workspaceView === "pivot" && (
                      <RTPLPivotTable
                        rtplWipPivot={rtplWipPivot}
                        draftPivotSegmentSet={draftPivotSegmentSet}
                        draftPivotLocationSet={draftPivotLocationSet}
                        pivotAllSegmentCount={pivotAllSegmentCount}
                        pivotLocationOptions={pivotLocationOptions}
                        pivotAllLocationCount={pivotAllLocationCount}
                        pivotSegmentFilterActive={pivotSegmentFilterActive}
                        appliedPivotSegmentLabel={appliedPivotSegmentLabel}
                        isPivotSegmentFilterOpen={isPivotSegmentFilterOpen}
                        setIsPivotSegmentFilterOpen={setIsPivotSegmentFilterOpen}
                        draftPivotSegments={draftPivotSegments}
                        setDraftPivotSegments={setDraftPivotSegments}
                        selectedPivotSegments={selectedPivotSegments}
                        selectedPivotCaseScope={selectedPivotCaseScope}
                        setSelectedPivotCaseScope={setSelectedPivotCaseScope}
                        pivotLocationFilterActive={pivotLocationFilterActive}
                        appliedPivotLocationLabel={appliedPivotLocationLabel}
                        isPivotLocationFilterOpen={isPivotLocationFilterOpen}
                        setIsPivotLocationFilterOpen={setIsPivotLocationFilterOpen}
                        draftPivotLocations={draftPivotLocations}
                        setDraftPivotLocations={setDraftPivotLocations}
                        selectedPivotLocations={selectedPivotLocations}
                        openPivotSegmentFilter={openPivotSegmentFilter}
                        toggleDraftPivotSegment={toggleDraftPivotSegment}
                        applyPivotSegmentFilter={applyPivotSegmentFilter}
                        openPivotLocationFilter={openPivotLocationFilter}
                        toggleDraftPivotLocation={toggleDraftPivotLocation}
                        applyPivotLocationFilter={applyPivotLocationFilter}
                        openPivotRecords={openPivotRecords}
                      />
                    )}


                    {workspaceView === "tn-view-status" && (
                      <TNViewStatusPage
                        selectedRegion={selectedRegion}
                        setSelectedRegion={setSelectedRegion}
                        activeRegionName={activeRegionName}
                        activeRegionBreakdown={activeRegionBreakdown}
                        tnViewMode={tnViewMode}
                        setTnViewMode={setTnViewMode}
                        tnFilterType={tnFilterType}
                        setTnFilterType={setTnFilterType}
                        selectedTnValue={selectedTnValue}
                        setSelectedTnValue={setSelectedTnValue}
                        regionDateMetadata={regionDateMetadata}
                        tnDateLabel={tnDateLabel}
                        regionKpiMetrics={regionKpiMetrics}
                        tnFilteredRows={tnFilteredRows}
                        getParsedDateForExcel={getParsedDateForExcel}
                        isSuperAdmin={session?.user?.role === "SUPER_ADMIN"}
                      />
                    )}

                    {workspaceView === "sla-tat" && (
                      <SLATatPage
                        selectedRegion={selectedRegion}
                        activeRegionName={activeRegionName}
                        pcRows={pcRows}
                        printFixRows={printFixRows}
                        printInstallationRows={printInstallationRows}
                        slaByTicket={fieldezSla.byTicket}
                        slaFreshness={fieldezSla.freshness}
                        slaLoading={fieldezSla.loading}
                        slaError={fieldezSla.error}
                        openRecordsWithFilter={openRecordsWithFilter}
                      />
                    )}

                    {workspaceView === "flex" && (
                      <FlexDashboard
                        rtplAnalyticsRows={rtplAnalyticsRows}
                        rtplCaseScopeOptions={rtplCaseScopeOptions}
                        selectedRtplCaseScope={selectedRtplCaseScope}
                        setSelectedRtplCaseScope={setSelectedRtplCaseScope}
                        rtplRegionOptions={rtplRegionOptions}
                        selectedRtplRegion={selectedRtplRegion}
                        setSelectedRtplRegion={setSelectedRtplRegion}
                        flexStatusMetrics={flexStatusMetrics}
                        openRecordsWithFilter={openRecordsWithFilter}
                      />
                    )}

                    {workspaceView === "flex-eod-bod" && (
                      <FlexEodBodPage
                        selectedRegion={selectedRegion}
                        setSelectedRegion={setSelectedRegion}
                        activeRegionName={activeRegionName}
                        activeRegionBreakdown={activeRegionBreakdown}
                        eodBodViewMode={eodBodViewMode}
                        setEodBodViewMode={setEodBodViewMode}
                        eodBodFilterType={eodBodFilterType}
                        setEodBodFilterType={setEodBodFilterType}
                        selectedEodBodValue={selectedEodBodValue}
                        setSelectedEodBodValue={setSelectedEodBodValue}
                        regionDateMetadata={regionDateMetadata}
                        chennaiKpiMetrics={chennaiKpiMetrics}
                        eodBodFilteredRows={eodBodFilteredRows}
                        getParsedDateForExcel={getParsedDateForExcel}
                        getDayOfWeek={getDayOfWeek}
                        isSuperAdmin={session?.user?.role === "SUPER_ADMIN"}
                      />
                    )}

                    {workspaceView === "admin-engineers" && (
                      <AdminEngineersPage />
                    )}

                    {workspaceView === "admin-rtpl-statuses" && (
                      <AdminRtplStatusesManager
                        onStatusesChanged={() => {
                          if (!session) return;
                          getRtplStatusesDropdown(session.token)
                            .then((res) => {
                              applyStatusBuckets(res);
                              setRtplStatusGroups(buildStatusGroups(res.statuses));
                            })
                            .catch(handleBackgroundError);
                        }}
                      />
                    )}

                    {workspaceView === "productivity" && (
                      <ProductivityPage
                        selectedRegion={selectedRegion}
                        setSelectedRegion={setSelectedRegion}
                        activeRegionName={activeRegionName}
                        productivityFilterType={productivityFilterType}
                        setProductivityFilterType={setProductivityFilterType}
                        selectedProductivityValue={selectedProductivityValue}
                        setSelectedProductivityValue={setSelectedProductivityValue}
                        productivityFromDate={productivityFromDate}
                        setProductivityFromDate={setProductivityFromDate}
                        productivityToDate={productivityToDate}
                        setProductivityToDate={setProductivityToDate}
                        engineerProductivityMetrics={engineerProductivityMetrics}
                        productivityDateLabel={productivityDateLabel}
                        loading={productivityDayLoading || productivityRangeLoading}
                        rangeError={productivityRangeError}
                        billCycles={productivityBillCycles}
                        regionsList={report?.regionBreakdown ?? []}
                        isSuperAdmin={session?.user?.role === "SUPER_ADMIN"}
                        openRecordsWithFilter={openRecordsWithFilter}
                        productivityRangeBounds={productivityRangeBounds}
                        fetchRangeCallDays={fetchProductivityRangeCallDays}
                      />
                    )}

                    {workspaceView === "closed-calls" && (
                      <ClosedCallsBrandTabs
                        token={session.token}
                        showAcer={
                          !isSpecialAccess &&
                          (session.user.role === "SUPER_ADMIN" ||
                            session.user.role === "REGION_ADMIN")
                        }
                        hpCount={closedInPeriodCount}
                        hpRegions={closedRegionBreakdown.map((region) => region.aspCode)}
                        selectedRegion={selectedRegion}
                        setSelectedRegion={setSelectedRegion}
                        reloadOn={report}
                      >
                        <ClosedCallsDashboardView
                          overallClosedCount={overallClosedCount}
                          closedRegionBreakdown={closedRegionBreakdown}
                          closedRows={closedRows}
                          selectedRegion={selectedRegion}
                          setSelectedRegion={setSelectedRegion}
                          openRecordsWithFilter={openRecordsWithFilter}
                          onOpenCaseDetail={(row) => setCaseDetailRow(row)}
                          closureImportToken={
                            !isSpecialAccess &&
                            (session.user.role === "SUPER_ADMIN" ||
                              session.user.role === "REGION_ADMIN")
                              ? session.token
                              : null
                          }
                          onClosureDatesImported={() => void handleRefreshWorkspace()}
                          feedbackToken={
                            // Regular admins, or a special-access credential with edit
                            // permission, may capture customer feedback.
                            !isSpecialAccess ||
                            specialAccess?.permissionLevel === "edit"
                              ? session.token
                              : null
                          }
                          // Read-only token for the closure-import / raw-data counts shown
                          // on the region cards. Every principal that can see this view
                          // can see those numbers.
                          summaryToken={session.token}
                        />
                      </ClosedCallsBrandTabs>
                    )}

                    {showDayOverDayComparison && workspaceView === "overview" && (
                      <ComparisonSummaryPanel report={report} />
                    )}
                    {showManualCarryForward && workspaceView === "overview" && (
                      <CarryForwardSummaryPanel report={report} />
                    )}

                    {showClosedCallLedger && overallClosedCount > 0 && workspaceView === "overview" ? (
                      <ClosedCallLedger
                        overallClosedCount={overallClosedCount}
                        closedTodayCount={closedTodayRows.length}
                        closedRegionBreakdown={closedRegionBreakdown}
                        showClosedOnly={showClosedOnly}
                        selectedRegion={selectedRegion}
                        openRecordsWithFilter={openRecordsWithFilter}
                      />
                    ) : null}
                  </div>

                  {workspaceView === "records" && (
                    <WiproCallsProvider show={isSuperAdmin} token={session.token}>
                    <RenderwaysTicketsGate
                      show={isSuperAdmin}
                      token={session.token}
                      brandCounts={brandRowCounts}
                      onBrand={switchRecordsBrand}
                    >
                    <WiproCallsGate
                      brandCounts={brandRowCounts}
                      onBrand={switchRecordsBrand}
                      engineers={engineersList}
                      statusGroups={rtplStatusGroups}
                    >
                    <div className="recordsArea" ref={recordsAreaRef}>
                      <div className="brandTabsRow">
                        <div className="brandTabs" role="tablist" aria-label="Brand">
                          {(["HP", "ACER"] as const).map((brand) => (
                            <button
                              key={brand}
                              type="button"
                              role="tab"
                              aria-selected={recordsBrand === brand}
                              className={`brandTab ${recordsBrand === brand ? "active" : ""}`}
                              onClick={() => switchRecordsBrand(brand)}
                            >
                              {brand === "HP" ? "HP" : "Acer"}
                              <span className="brandTabCount">{formatNumber(brandRowCounts[brand])}</span>
                            </button>
                          ))}
                          <RenderwaysTicketTab />
                          <WiproTab />
                        </div>
                        {recordsBrand === "ACER" ? (
                          <div className="brandTabsActions">
                            {!isSpecialAccess ? (
                              <div className="brandTabs" role="tablist" aria-label="Acer view">
                                {(["open", "all"] as const).map((view) => (
                                  <button
                                    key={view}
                                    type="button"
                                    role="tab"
                                    aria-selected={acerView === view}
                                    className={`brandTab ${acerView === view ? "active" : ""}`}
                                    onClick={() => setAcerView(view)}
                                  >
                                    {view === "open" ? "Today's calls" : "All calls (open & closed)"}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                            {brandNotice ? (
                              <span className="brandNotice success" role="status">{brandNotice}</span>
                            ) : null}
                            {isSuperAdmin && !isSpecialAccess && session ? (
                              <button
                                type="button"
                                className="premiumActionBtn primary"
                                onClick={() => {
                                  setBrandNotice(null);
                                  setIsAcerPasteOpen(true);
                                }}
                              >
                                + Add Acer calls
                              </button>
                            ) : null}
                            {isSuperAdmin && !isSpecialAccess && session ? (
                              <AcerWhatsappButton
                                token={session.token}
                                onCallAdded={(summary) => {
                                  setBrandNotice(`${summary}. Refreshing the list…`);
                                  setAcerView("open");
                                  // The call joins today's report when it is generated; do that now.
                                  void handleRefreshWorkspace().then(() => setBrandNotice(`${summary}.`));
                                }}
                              />
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                      {/* RTPL status summary: HP's calls on the HP tab, Acer's on the Acer tab. */}
                      {recordsSubView === "open" ? (
                      <RTPLDashboard
                        woMail={woMail}
                        rtplAnalyticsDate={rtplAnalyticsDate}
                        setRtplAnalyticsDate={setRtplAnalyticsDate}
                        rtplAnalyticsRows={rtplAnalyticsRows}
                        rtplCaseScopeOptions={rtplCaseScopeOptions}
                        selectedRtplCaseScope={selectedRtplCaseScope}
                        setSelectedRtplCaseScope={selectRecordsRtplScope}
                        rtplRegionOptions={rtplRegionOptions}
                        selectedRtplRegion={selectedRtplRegion}
                        setSelectedRtplRegion={selectRecordsRtplRegion}
                        rtplTimeCards={rtplTimeCards}
                        selectedRtplTimeCard={selectedRtplTimeCard}
                        openRtplCheckpointModal={openRtplCheckpointModal}
                        openRecordsWithFilter={openRecordsWithFilter}
                        bodFixedTime={bodFixedTime}
                        bodSnapshot={bodSnapshot}
                        onFixBod={handleFixBod}
                        onDownloadBodEod={handleDownloadBodEod}
                        hideTimeCards={true}
                        loading={rtplDayLoading}
                      />
                      ) : null}
                      {recordsSubView === "all" && session ? (
                        <AcerCallsManager
                          token={session.token}
                          isSuperAdmin={isSuperAdmin}
                          onChanged={(message) => {
                            setBrandNotice(message);
                            // Reopen / edit / delete change what today's report lists.
                            void handleRefreshWorkspace().then(() => setBrandNotice(message));
                          }}
                        />
                      ) : null}
                      {recordsSubView === "open" ? (
                      <>
                      {/* Per-region Final EOD: closing a region's day freezes
                          these records, so the control belongs with them. The
                          multi-region bar is for SUPER_ADMIN and for a special-access
                          credential granted more than one region (its entries are
                          already scoped to the grant); a REGION_ADMIN — or a
                          single-region credential — gets a compact own-region button
                          in the toolbar below instead. */}
                      {(session?.user?.role === "SUPER_ADMIN" ||
                        (isSpecialAccess && productivityEodRegions.length > 1)) && (
                        <RegionDayStatusBar
                          regions={productivityEodRegions}
                          workingDate={productivityEodDateIso}
                          busyRegionId={eodBusyRegionId}
                          onCloseRegionEod={handleCloseRegionEod}
                          onReopenRegionEod={handleReopenRegionEod}
                        />
                      )}
                      {recordsBrand === "HP" ? (
                      <div className="recordsScopeRow">
                        {/* Active category breakdown grid layout */}
                        <div className="recordsScopeCard">
                          {/* Col 1: Total info */}
                          <div className="recordsScopeColInfo">
                            {activeRegionName ? (
                              <span className="recordsScopeRegion">{activeRegionName}</span>
                            ) : null}
                            <span className="recordsScopeLabel">{recordsScopeLabel}</span>
                            <strong className="recordsScopeTotal">{formatNumber(recordsScopeTotal)}</strong>
                          </div>

                          {/* Col 2: Category Split */}
                          <div className="recordsScopeColSplit">
                            <span className="recordsScopeColHeader">Category Split</span>
                            <div className="recordsScopeSplit" style={{ marginTop: 0 }}>
                              <button
                                type="button"
                                className="recordsScopeSplitItem"
                                title="Show Consumer records only"
                                onClick={() => openRecordsWithFilter({ region: selectedRegion, consumerOnly: true })}
                              >
                                <span>Consumer</span>
                                <strong>{formatNumber(recordsScopeConsumer)}</strong>
                              </button>
                              <button
                                type="button"
                                className="recordsScopeSplitItem"
                                title="Show Commercial records only"
                                onClick={() => openRecordsWithFilter({ region: selectedRegion, commercialOnly: true })}
                              >
                                <span>Commercial</span>
                                <strong>{formatNumber(recordsScopeCommercial)}</strong>
                              </button>
                            </div>
                          </div>

                          {/* Col 3: Type Split */}
                          <div className="recordsScopeColSplit">
                            <span className="recordsScopeColHeader">Type Split</span>
                            <div className="recordsScopeSplit" style={{ marginTop: 0 }}>
                              <button
                                type="button"
                                className="recordsScopeSplitItem"
                                title="Show Warranty records only"
                                onClick={() => openRecordsWithFilter({ region: selectedRegion, warrantyOnly: true })}
                              >
                                <span>Warranty</span>
                                <strong>{formatNumber(recordsScopeWarranty)}</strong>
                              </button>
                              <button
                                type="button"
                                className="recordsScopeSplitItem"
                                title="Show Trade records only"
                                onClick={() => openRecordsWithFilter({ region: selectedRegion, tradeOnly: true })}
                              >
                                <span>Trade</span>
                                <strong>{formatNumber(recordsScopeTrade)}</strong>
                              </button>
                            </div>
                          </div>

                          {/* Col 4: Segment Breakdown */}
                          {recordsScopeSegmentMix ? (
                            <div className="recordsScopeColChips">
                              <span className="recordsScopeColHeader">Segment Breakdown</span>
                              <div className="recordsScopeChips" style={{ marginTop: 0 }}>
                                {recordsScopeSegmentMix.map((item) => (
                                  <button
                                    key={item.key}
                                    type="button"
                                    className="recordsScopeChip"
                                    title={`Show ${item.label} records only`}
                                    onClick={item.onSelect}
                                  >
                                    <strong>{formatNumber(item.count)}</strong> {item.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : null}

                          {/* Col 5: Manual Action */}
                          <div className="recordsScopeColManual">
                            <span className="recordsScopeColHeader">Manual Action</span>
                            <div className="recordsScopeManualInfo">
                              <span>Pending</span>
                              <strong className={recordsScopeManualPending > 0 ? "pending" : ""}>
                                {formatNumber(recordsScopeManualPending)}
                              </strong>
                            </div>
                          </div>
                        </div>
                      </div>
                      ) : null}
                      <div className="downloadActions recordsToolbar">
                        {/* Download Excel / Download CSV / View Engineer Productivity
                            hidden per employee request (2026-07): exports run from the
                            header Export button, productivity from the sidebar. Kept
                            commented for easy restore.
                        <div className="downloadActionGroup">
                          <button
                            className="downloadBtn excelBtn"
                            onClick={exportRecordsExcel}
                          >
                            Download Excel (.xlsx)
                          </button>
                          <button
                            className="downloadBtn csvBtn"
                            onClick={() => exportReport((r) => downloadReportAsExcel(r, visibleColumns))}
                          >
                            Download CSV
                          </button>
                          {(session?.user?.role === "SUPER_ADMIN" || (selectedRegion && selectedRegion !== "ALL" && regionKpiMetrics)) && (
                            <button
                              type="button"
                              className="downloadBtn excelBtn"
                              style={{ background: "linear-gradient(135deg, #f97316, #ea580c)", borderColor: "#f97316", color: "#ffffff" }}
                              onClick={() => setWorkspaceView("productivity")}
                            >
                              📊 VIEW ENGINEER PRODUCTIVITY
                            </button>
                          )}
                        </div>
                        */}
                        <div className="recordsToolbarRight">
                          <div className="recordsSearchBar">
                            <DebouncedSearchInput
                              id="records-search"
                              type="search"
                              value={recordsSearchQuery}
                              aria-label="Search records"
                              placeholder="Search WO, case ID, trade..."
                              onDebouncedChange={setRecordsSearchQuery}
                            />
                          </div>
                          <div className="columnsMenu" ref={columnsMenuRef}>
                            <button
                              type="button"
                              className={`secondaryButton columnsMenuTrigger ${hiddenColumns.size > 0 ? "active" : ""}`}
                              aria-haspopup="menu"
                              aria-expanded={isColumnsMenuOpen}
                              onClick={() => setIsColumnsMenuOpen((open) => !open)}
                              title="Show or hide table columns"
                            >
                              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                                <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" stroke="currentColor" />
                                <path d="M6 2.5v11M10 2.5v11" stroke="currentColor" />
                              </svg>
                              Columns
                              {hiddenColumns.size > 0 ? (
                                <span className="columnsMenuCount">{hiddenColumns.size}</span>
                              ) : null}
                            </button>
                            {isColumnsMenuOpen ? (
                              <div className="columnsMenuPopover" role="menu">
                                <div className="columnsMenuHeader">
                                  <span>Show columns</span>
                                  <button
                                    type="button"
                                    className="columnsMenuReset"
                                    disabled={hiddenColumns.size === 0}
                                    onClick={() => setHiddenColumns(new Set())}
                                  >
                                    Show all
                                  </button>
                                </div>
                                <div className="columnsMenuList">
                                  {availableColumns.map((column) => {
                                    const locked = ALWAYS_VISIBLE_COLUMNS.has(column);
                                    const isVisible = !hiddenColumns.has(column);
                                    return (
                                      <label
                                        key={column}
                                        className={`columnsMenuItem ${locked ? "locked" : ""}`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isVisible}
                                          disabled={locked}
                                          onChange={() => {
                                            if (locked) {
                                              return;
                                            }
                                            setHiddenColumns((current) => {
                                              const next = new Set(current);
                                              if (next.has(column)) {
                                                next.delete(column);
                                              } else {
                                                next.add(column);
                                              }
                                              return next;
                                            });
                                          }}
                                        />
                                        <span className="columnsMenuLabel">{column}</span>
                                        {locked ? (
                                          <span className="columnsMenuLock" title="Always visible">
                                            Locked
                                          </span>
                                        ) : null}
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            className="secondaryButton fullRecordButton"
                            onClick={() => setIsRecordsTableMaximized(true)}
                            title="Expand the records table to full screen"
                          >
                            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                              <path d="M2 6V2.5h3.5M14 6V2.5h-3.5M2 10v3.5h3.5M14 10v3.5h-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                            Full Screen
                          </button>
                          <button
                            type="button"
                            className="secondaryButton backToDashboardButton"
                            onClick={() => setWorkspaceView("overview")}
                          >
                            Back to Dashboard
                          </button>
                          {ownRegionEod && (
                            <RegionEodQuickAction
                              region={ownRegionEod}
                              busy={eodBusyRegionId === ownRegionEod.regionId}
                              onCloseRegionEod={handleCloseRegionEod}
                            />
                          )}
                        </div>
                      </div>

                      {colFilters.activeFilterCount > 0 && (
                        <div className="colFilterSummary">
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                            <path d="M1 2h14l-5.5 6.5V14l-3-1.5V8.5L1 2z" fill="currentColor" />
                          </svg>
                          <span>
                            {colFilters.activeFilterCount} column filter{colFilters.activeFilterCount > 1 ? "s" : ""} active
                            {" · "}
                            {filteredRows.length} of {regionFilteredRows.length} rows shown
                          </span>
                          <button type="button" onClick={colFilters.resetAll}>Clear All Filters</button>
                        </div>
                      )}
                      {recordsSearchQuery && (
                        <div className="colFilterSummary">
                          <span>
                            Search "{recordsSearchQuery}" active
                            {" - "}
                            {filteredRows.length} of {columnFilteredRows.length} rows shown
                          </span>
                          <button
                            type="button"
                            onClick={() => setRecordsSearchQuery("")}
                          >
                            Clear Search
                          </button>
                        </div>
                      )}

                      {renderDetailedRecordsTable(filteredRows)}
                      </>
                      ) : null}
                    </div>
                    </WiproCallsGate>
                    </RenderwaysTicketsGate>
                    </WiproCallsProvider>
                  )}
                </section>
              ) : null}

              {upload && showUploadBatches && workspaceView === "overview" ? (
                <section className="panel">
                  <div className="sectionHeader">
                    <h2>Upload Batches</h2>
                    <button type="button" disabled={isBusy || !canUseBatches} onClick={() => void handlePreview()}>
                      Preview Matches
                    </button>
                  </div>
                  <div className="batchGrid">
                    {upload.batches.map((batch) => {
                      const validation = upload.validations.find((v) => v.sourceType === batch.sourceType);
                      const hasMissingColumns = validation && !validation.isValid && validation.missingColumns.length > 0;
                      return (
                        <div className="batchCard" key={batch.id}>
                          <span>{SOURCE_LABELS[batch.sourceType]}</span>
                          <strong>{batch.rowCount} rows</strong>
                          <code>{batch.id}</code>
                          <StatusPill tone={batch.errorCount === 0 && !hasMissingColumns ? "good" : "warn"}>
                            {batch.status}
                          </StatusPill>
                          {hasMissingColumns && (
                            <div style={{ color: "var(--danger)", fontSize: "11px", fontWeight: "bold", marginTop: "4px" }}>
                              Missing columns: {validation.missingColumns.join(", ")}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {preview && showMatchPreviewSection && workspaceView === "overview" ? (
                <MatchPreviewSection
                  preview={preview}
                  isBusy={isBusy}
                  canUseBatches={canUseBatches}
                  handleGenerate={handleGenerate}
                  selectedPreviewCategory={selectedPreviewCategory}
                  setSelectedPreviewCategory={setSelectedPreviewCategory}
                  selectedRecords={selectedRecords}
                />
              ) : null}

              {workspaceView === "overview" && (
                <DashboardToggles
                  showDayOverDayComparison={showDayOverDayComparison}
                  setShowDayOverDayComparison={setShowDayOverDayComparison}
                  showMatchPreviewSection={showMatchPreviewSection}
                  setShowMatchPreviewSection={setShowMatchPreviewSection}
                  showManualCarryForward={showManualCarryForward}
                  setShowManualCarryForward={setShowManualCarryForward}
                  showCaseTypeOverview={showCaseTypeOverview}
                  setShowCaseTypeOverview={setShowCaseTypeOverview}
                  showCustomerSegmentSplit={showCustomerSegmentSplit}
                  setShowCustomerSegmentSplit={setShowCustomerSegmentSplit}
                  showClosedCallLedger={showClosedCallLedger}
                  setShowClosedCallLedger={setShowClosedCallLedger}
                  showUploadBatches={showUploadBatches}
                  setShowUploadBatches={setShowUploadBatches}
                />
              )}
            </section>
          </section>
        </div>
      </main>

      {/* Full-screen loader for long operations (generate/upload/preview).
          Fades in only after ~250ms of busy, so quick actions never flash it. */}
      {isBusy ? (
        <BusyOverlay />
      ) : isLoadingInitialHistory ? (
        <BusyOverlay label="Loading your workspace…" sublabel="Finding today's report" />
      ) : null}

      {/* 3. Super Admin Engineer Productivity Dashboard Page */}
      {/* Replaced with direct panel rendering under workspaceView === "productivity" */}

      {isRtplTimeModalOpen && selectedRtplTimeCard && (
        <RTPLTimeModal
          selectedRtplTimeCard={selectedRtplTimeCard}
          selectedRtplModalStatus={selectedRtplModalStatus}
          selectedRtplModalDetails={selectedRtplModalDetails}
          visibleRtplTimeDetails={visibleRtplTimeDetails}
          hiddenRtplTimeDetailCount={hiddenRtplTimeDetailCount}
          setIsRtplTimeModalOpen={setIsRtplTimeModalOpen}
        />
      )}

      {isEditModalOpen && editingSerialNo !== null && (
        <EditRecordModal
          editingSerialNo={editingSerialNo}
          savingSerialNo={savingSerialNo}
          draftOutput={draftOutput}
          setDraftOutput={setDraftOutput}
          engineersList={scopedEngineersList}
          rtplStatusGroups={rtplStatusGroups}
          cancelEditing={cancelEditing}
          saveEditing={saveEditing}
          saveError={saveError}
          onViewDetails={() => {
            // The eye in the modal header: open the read-only case drawer on
            // top of the modal for the row being edited.
            const row = resolveEditingRow(report, editingSerialNo);
            if (row) setCaseDetailRow(row);
          }}
        />
      )}

      {caseDetailRow && session && (
        <CaseDetailDrawer
          row={caseDetailRow}
          token={session.token}
          localStatusChanges={rtplStatusChanges}
          onClose={() => setCaseDetailRow(null)}
        />
      )}

      {/* Full details for stale Flex Status tickets — opened from "View all". */}
      {isAcerPasteOpen && session ? (
        <AcerCallsPasteModal
          token={session.token}
          onClose={() => setIsAcerPasteOpen(false)}
          onSaved={(result) => {
            setIsAcerPasteOpen(false);
            const added = result.created.length;
            const reopened = result.reopened.length;
            const skipped = result.skippedExisting.length;
            const summary =
              `${added} Acer call${added === 1 ? "" : "s"} added` +
              (reopened > 0 ? `, ${reopened} reopened` : "") +
              (skipped > 0 ? `, ${skipped} already open` : "");
            setBrandNotice(`${summary}. Refreshing the list…`);
            setAcerView("open");
            setRecordsBrand("ACER");
            // The calls join the report when it is generated; do that now.
            void handleRefreshWorkspace().then(() => setBrandNotice(`${summary}.`));
          }}
        />
      ) : null}

      {isStaleModalOpen && staleFlexRows.length > 0 && (
        <div className="modalOverlay" onClick={() => setIsStaleModalOpen(false)}>
          <div
            className="modalCard staleFlexModal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modalHeader">
              <div className="modalTitleGroup">
                <span className="modalEyebrow">Status Aging</span>
                <h2 className="modalTitle">
                  {formatNumber(staleFlexRows.length)} record(s) with Status Aging{" "}
                  <span className="highlightText">
                    {STALE_FLEX_THRESHOLD_DAYS}+ days
                  </span>
                </h2>
              </div>
              <button
                type="button"
                className="modalCloseBtn"
                onClick={() => setIsStaleModalOpen(false)}
                title="Close"
              >
                &times;
              </button>
            </div>

            <div className="staleFlexModalBody">
              <div className="staleFlexModalPanel">
                <table className="staleFlexTable">
                  <thead>
                    <tr>
                      <th>Ticket ID</th>
                      <th>Flex Status</th>
                      <th className="staleFlexDaysCol">Days</th>
                      <th>Location</th>
                      <th>Engineer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staleFlexRows.map((row) => {
                      const ticketId = String(row.output["Ticket ID"] ?? "");
                      const days = row.enriched?.current_status_aging ?? 0;
                      const engineer = String(row.output["Engineer"] ?? "").trim();
                      return (
                        <tr
                          key={row.serialNo}
                          className={`staleFlexRow ${staleSeverityClass(days)}`}
                          role="button"
                          tabIndex={0}
                          title={`Filter records to ticket ${ticketId || "—"}`}
                          onClick={() => jumpToStaleTicket(ticketId)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              jumpToStaleTicket(ticketId);
                            }
                          }}
                        >
                          <td className="staleFlexTicket">{ticketId || "—"}</td>
                          <td>{String(row.output["Flex Status"] ?? "—")}</td>
                          <td className="staleFlexDaysCol">
                            <span className="staleFlexDaysBadge">{days}</span>
                          </td>
                          <td>{String(row.output["Location"] ?? "—")}</td>
                          <td>{engineer || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="modalActions">
                <button
                  type="button"
                  className="secondaryButton"
                  onClick={() => setIsStaleModalOpen(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
