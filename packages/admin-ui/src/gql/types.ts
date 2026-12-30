/*
 * View-model types for the Admin views: the shapes the tables and editors
 * render, produced by each view's mapper (odb/cfp.ts, odb/programs.ts, …) from the
 * codegen-typed ODB responses. Wire types come from codegen (src/gql/odb/gen);
 * these stay hand-modeled because they are UI domain shapes, not the schema.
 */
import type { Partner } from '@/gql/sso/gen/graphql';

import type {
  ConfigurationRequestStatus,
  ExchangePartner,
  GeminiCallForProposalsType,
  Instrument,
  KeckInstrument,
  Observatory,
  ProgramStatus,
  ProposalStatus,
  ScienceBand,
  ScienceSubtype,
  SubaruCallForProposalsType,
  SubaruInstrument,
  TimeAccountingCategory,
  TimingWindowInclusion,
  TooActivation,
} from './odb/gen/graphql';

// The schema enums the views model with — re-exported so feature code can
// import them alongside the view-model types they appear in.
export type {
  ConfigurationRequestStatus,
  ExchangePartner,
  Instrument,
  KeckInstrument,
  Observatory,
  ProgramStatus,
  ProposalStatus,
  ScienceBand,
  ScienceSubtype,
  SubaruCallForProposalsType,
  SubaruInstrument,
  TimeAccountingCategory,
  TimingWindowInclusion,
  TooActivation,
};

/** ExchangePartner → display label. Exchange partners (Keck, Subaru) may apply
 *  for Gemini time on a Gemini call (sc-9610); they participate alongside the
 *  regular partner countries. `satisfies` makes a new value a compile error. */
export const EXCHANGE_PARTNER_LABEL = {
  KECK: 'Keck',
  SUBARU: 'Subaru',
} as const satisfies Record<ExchangePartner, string>;

export const EXCHANGE_PARTNERS = Object.keys(EXCHANGE_PARTNER_LABEL) as readonly ExchangePartner[];

/** Which Gemini telescope a request's instrument belongs to. A UI-derived
 *  notion (from the instrument, in odb/changeRequests.ts), not the schema's
 *  `Site` enum (GN/GS) — none of our operations select a Site field, so
 *  codegen doesn't emit that type. */
export type Site = 'NORTH' | 'SOUTH';

// --- Calls for Proposals view (ODB CallForProposals) ---------------------

/** GeminiCallForProposalsType → display label. `satisfies` makes a new enum
 *  value a compile error here rather than a blank cell. */
export const CFP_TYPE_LABEL = {
  REGULAR_SEMESTER: 'Regular Semester',
  FAST_TURNAROUND: 'Fast Turnaround',
  LARGE_PROGRAM: 'Large Program',
  DIRECTORS_TIME: "Director's Time",
  POOR_WEATHER: 'Poor Weather',
  DEMO_SCIENCE: 'Demo Science',
  SYSTEM_VERIFICATION: 'System Verification',
} as const satisfies Record<GeminiCallForProposalsType, string>;

export type CfpType = GeminiCallForProposalsType;

/** SubaruCallForProposalsType → display label. */
export const SUBARU_CFP_TYPE_LABEL = {
  NORMAL: 'Normal',
  INTENSIVE: 'Intensive',
} as const satisfies Record<SubaruCallForProposalsType, string>;

/** Observatory → display label, used for the Type column of Keck/exchange
 *  calls (Keck has no call type) and the observatory picker. */
export const OBSERVATORY_LABEL = {
  GEMINI: 'Gemini',
  KECK: 'Keck',
  SUBARU: 'Subaru',
} as const satisfies Record<Observatory, string>;

/** KeckInstrument → display label. */
export const KECK_INSTRUMENT_LABEL = {
  HIRES: 'HIRES',
  OTHER: 'Other',
} as const satisfies Record<KeckInstrument, string>;

export const KECK_INSTRUMENTS = Object.keys(KECK_INSTRUMENT_LABEL) as KeckInstrument[];

/** SubaruInstrument → display label. */
export const SUBARU_INSTRUMENT_LABEL = {
  FOCAS: 'FOCAS',
  HDS: 'HDS',
  HSC: 'HSC',
  IRCS: 'IRCS',
  MOIRCS: 'MOIRCS',
  PFS: 'PFS',
  VISITOR: 'Visitor',
} as const satisfies Record<SubaruInstrument, string>;

export const SUBARU_INSTRUMENTS = Object.keys(SUBARU_INSTRUMENT_LABEL) as SubaruInstrument[];

/** RA/Dec window for one site. */
export interface SiteCoordinateLimits {
  readonly raStart: number; // hours, 0–24
  readonly raEnd: number;
  readonly decStart: number; // degrees, −90–90
  readonly decEnd: number;
}

/** A partner's participation in a call, with an optional deadline override. */
export interface CfpPartner {
  readonly partner: Partner;
  readonly deadlineOverride?: string; // ISO date; falls back to the CfP default
}

/** An exchange partner's participation in a Gemini call (sc-9610). Mirrors
 *  `CfpPartner`, keyed by the ExchangePartner enum (Keck/Subaru). */
export interface CfpExchangePartner {
  readonly partner: ExchangePartner;
  readonly deadlineOverride?: string; // ISO date; falls back to the CfP default
}

/** Observatory-specific properties of a call. Exactly one variant applies,
 *  matching the ODB's guarantee that exactly one of `gemini`/`keck`/`subaru`
 *  is non-null (sc-9608). The `observatory` tag discriminates the union. */
export type CfpDetails =
  | {
      readonly observatory: 'GEMINI';
      readonly type: CfpType;
      readonly proprietaryMonths: number;
      readonly allowsNonPartnerPi: boolean;
      readonly instruments: readonly Instrument[];
      /** Exchange partners (Keck/Subaru) that may apply for Gemini time on this
       *  call (sc-9610). Gemini-only; the other observatories have no analogue. */
      readonly exchangePartners: readonly CfpExchangePartner[];
      /** Gemini uses per-site (north/south) coordinate limits. */
      readonly north: SiteCoordinateLimits;
      readonly south: SiteCoordinateLimits;
    }
  | {
      readonly observatory: 'KECK';
      readonly instruments: readonly KeckInstrument[];
      /** Keck (single-site) coordinate limits. */
      readonly limits: SiteCoordinateLimits;
    }
  | {
      readonly observatory: 'SUBARU';
      readonly type: SubaruCallForProposalsType;
      readonly instruments: readonly SubaruInstrument[];
      /** Subaru (single-site) coordinate limits. */
      readonly limits: SiteCoordinateLimits;
    };

/** The call a proposal was submitted to, as the proposal and program tables show it (sc-12124). */
export interface ProposalCall {
  readonly id: string;
  readonly title: string;
  /** The latest of the call's submission deadlines (ISO-8601 UTC); null when it has none. */
  readonly deadline: string | null;
}

/** A Call for Proposals as the view renders it. The fields common to every
 *  observatory live at the top level; `details` carries the observatory-specific
 *  properties as a discriminated union (sc-9608). */
export interface CallForProposals {
  readonly id: string;
  /** Whether the call is visible (ODB existence = PRESENT). Unchecking it
   *  soft-deletes the call (existence = DELETED); it stays discoverable via the
   *  "Invisible" facet (sc-9612). */
  readonly visible: boolean;
  readonly title: string;
  readonly semester: string; // e.g. "2027B"
  readonly activeStart: string; // ISO date
  readonly activeEnd: string;
  readonly active: boolean;
  readonly defaultDeadline: string; // ISO date
  readonly partners: readonly CfpPartner[];
  readonly details: CfpDetails;
}

/** The Type column / facet value for a call: the Gemini or Subaru call type
 *  label, or the observatory name for Keck (which has no call type). */
export function cfpTypeLabel(c: CallForProposals): string {
  switch (c.details.observatory) {
    case 'GEMINI':
      return CFP_TYPE_LABEL[c.details.type];
    case 'SUBARU':
      return SUBARU_CFP_TYPE_LABEL[c.details.type];
    case 'KECK':
      return OBSERVATORY_LABEL.KECK;
  }
}

/** ODB `Instrument` enum → display label. Keys are the complete enum
 *  (enforced by `satisfies`); models carry enum values and only the UI
 *  renders labels, so membership checks never depend on display formatting. */
export const INSTRUMENT_LABEL = {
  ACQ_CAM_NORTH: 'Acq Cam North',
  ACQ_CAM_SOUTH: 'Acq Cam South',
  ALOPEKE: 'Alopeke',
  FLAMINGOS2: 'Flamingos-2',
  GHOST: 'GHOST',
  GMOS_NORTH: 'GMOS-N',
  GMOS_SOUTH: 'GMOS-S',
  GNIRS: 'GNIRS',
  GPI: 'GPI',
  GSAOI: 'GSAOI',
  IGRINS2: 'IGRINS-2',
  MAROON_X: 'MAROON-X',
  NIRI: 'NIRI',
  SCORPIO: 'SCORPIO',
  VISITOR_NORTH: 'Visitor North',
  VISITOR_SOUTH: 'Visitor South',
  ZORRO: 'Zorro',
} as const satisfies Record<Instrument, string>;

/** Instruments offerable on a call, in checklist (label) order. */
export const INSTRUMENTS = (Object.keys(INSTRUMENT_LABEL) as readonly Instrument[])
  .slice()
  .sort((a, b) => INSTRUMENT_LABEL[a].localeCompare(INSTRUMENT_LABEL[b]));

// --- Programs view (ODB Program) ------------------------------------------

/** The two ScienceSubtypes the Admin class dropdown offers. */
export type ProgramClass = Extract<ScienceSubtype, 'QUEUE' | 'CLASSICAL'>;
export const PROGRAM_CLASSES: readonly ProgramClass[] = ['QUEUE', 'CLASSICAL'];
export const PROGRAM_CLASS_LABEL: Record<ProgramClass, string> = { QUEUE: 'Queue', CLASSICAL: 'Classical' };

/** ProgramStatus → display label (sc-10277). The complete enum (satisfies
 *  Record) so a new status is a compile error here, not a blank menu item. */
export const PROGRAM_STATUS_LABEL = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  COMPLETE: 'Complete',
  INCOMPLETE: 'Incomplete',
} as const satisfies Record<ProgramStatus, string>;

export const PROGRAM_STATUSES = Object.keys(PROGRAM_STATUS_LABEL) as readonly ProgramStatus[];

/** Every proposal ScienceSubtype → its display label, for the Programs and
 *  Proposals tables' "Type" column (sc-9581). The complete enum (satisfies
 *  Record) so a new subtype is a compile error here, not a blank cell. */
export const SCIENCE_SUBTYPE_LABEL = {
  CLASSICAL: 'Classical',
  DEMO_SCIENCE: 'Demo Science',
  DIRECTORS_TIME: "Director's Time",
  FAST_TURNAROUND: 'Fast Turnaround',
  LARGE_PROGRAM: 'Large Program',
  POOR_WEATHER: 'Poor Weather',
  QUEUE: 'Queue',
  SYSTEM_VERIFICATION: 'System Verification',
} satisfies Record<ScienceSubtype, string>;

export const BANDS: readonly ScienceBand[] = ['BAND1', 'BAND2', 'BAND3', 'BAND4'];
export const BAND_LABEL: Record<ScienceBand, string> = {
  BAND1: 'Band-1',
  BAND2: 'Band-2',
  BAND3: 'Band-3',
  BAND4: 'Band-4',
};

/** TimeAccountingCategory → display name, in schema order, matching the ODB
 *  enum descriptions (and Explore's time-award table). A superset of the SSO
 *  `Partner` enum: alongside the partner countries it covers exchanges
 *  (Keck/Subaru/CFHT), special programs (Director's Time, Large Program, …) and
 *  the observatory's own Calibration/Engineering time (sc-9670). `satisfies`
 *  makes a new schema value a compile error here rather than a blank cell. */
export const TIME_ACCOUNTING_CATEGORY_LABEL = {
  AR: 'Argentina',
  BR: 'Brazil',
  CA: 'Canada',
  CAL: 'Calibration',
  CFHT: 'CFHT Exchange',
  CL: 'Chile',
  DD: "Director's Time",
  DS: 'Demo Science',
  ENG: 'Engineering',
  GT: 'Guaranteed Time',
  JP: 'Subaru',
  KECK: 'Keck Exchange',
  KR: 'Republic of Korea',
  LP: 'Large Program',
  LTP: 'Limited-term Participant',
  SV: 'System Verification',
  UH: 'University of Hawaii',
  US: 'United States',
} as const satisfies Record<TimeAccountingCategory, string>;

/** Every time-accounting category, in schema order — the row options for the
 *  time-awards grid. Derived from the label map's keys so it stays exhaustive
 *  automatically: a new schema value forces a label above (via `satisfies`),
 *  and appears here for free with no second list to keep in sync. */
export const TIME_ACCOUNTING_CATEGORIES = Object.keys(
  TIME_ACCOUNTING_CATEGORY_LABEL,
) as readonly TimeAccountingCategory[];

/** One cell of the time-awards grid: hours allocated to a time-accounting
 *  category in a science band. */
export interface Allocation {
  readonly category: TimeAccountingCategory;
  readonly scienceBand: ScienceBand;
  readonly hours: number;
}

export const TOO_STATUSES: readonly TooActivation[] = ['NONE', 'RAPID', 'INTERRUPTING'];
/** Shown for a program with no ceiling, which the ODB reads as no restriction. */
export const NO_TOO_CEILING_LABEL = 'Unrestricted';
/** ToO-dropdown sentinel for "no ceiling" — a real string, since PrimeReact
 *  mishandles a null option value. */
export const NO_CEILING_OPTION = 'NO_CEILING';
export const tooCeilingToOption = (ceiling: TooActivation | null): string => ceiling ?? NO_CEILING_OPTION;
export const tooCeilingFromOption = (option: string): TooActivation | null =>
  option === NO_CEILING_OPTION ? null : (option as TooActivation);

export const TOO_LABEL: Record<TooActivation, string> = {
  NONE: 'None',
  RAPID: 'Rapid',
  INTERRUPTING: 'Interrupting',
};

/** A contact scientist: an SSO/ODB user holding a SUPPORT_* ProgramUser role.
 *  `programUserId` is set for contacts already on the program (used to remove
 *  them); `userId` for roster picks not yet linked (used to add them). */
export interface ContactScientist {
  readonly name: string;
  readonly userId?: string;
  readonly programUserId?: string;
}

export interface Program {
  readonly id: string; // internal ProgramId, e.g. "p-172"
  /** Program reference label ("G-2027B-1234-Q"); falls back to the id. */
  readonly reference: string;
  readonly name: string;
  readonly pi: string;
  /** Derived from the proposal type's GraphQL __typename (Queue vs Classical) —
   *  there is no separate "programClass" field in the ODB schema. Other
   *  proposal types (LargeProgram, FastTurnaround, …) aren't Queue/Classical;
   *  default them to QUEUE since the Admin form only offers those two. */
  readonly programClass: ProgramClass;
  /** The proposal's full ScienceSubtype (Queue, Classical, Large Program, …)
   *  for the table's Type column (sc-9581); null when the program has no
   *  proposal. Distinct from programClass, which the editor collapses to the
   *  two editable classes. */
  readonly programType: ScienceSubtype | null;
  /** The call its proposal was submitted to; null when it has none. */
  readonly call: ProposalCall | null;
  /** The program's ToO activation ceiling: the most disruptive activation its
   *  observations may declare. Null means no restriction. */
  readonly tooStatus: TooActivation | null;
  /** Program users with role SUPPORT_PRIMARY/SUPPORT_SECONDARY — the real
   *  Gemini "contact scientist" roles. */
  readonly contactScientists: readonly ContactScientist[];
  /** Active date range (ISO). Every program has a start/end (the ODB's
   *  1901/2099 sentinels are shown blank), always editable as dates. */
  readonly activeStart: string;
  readonly activeEnd: string;
  /** Effective program status — `explicitStatus` if set, else `defaultStatus`
   *  (sc-10277). This is the value the dropdown shows when no override is set. */
  readonly status: ProgramStatus;
  /** Staff override of the status; null means "Automatic" (use the derived
   *  status). Editing this is the whole of sc-10277. */
  readonly explicitStatus: ProgramStatus | null;
  /** Date-derived status (ACTIVE within the active period, else INACTIVE),
   *  shown as the "Automatic (…)" hint so clearing the override is legible. */
  readonly defaultStatus: ProgramStatus;
  readonly proprietaryMonths: number;
  /** Queue proposals only — ConsiderForBand3 is CONSIDER/DO_NOT_CONSIDER/UNSET
   *  in the ODB. True = CONSIDER, false = DO_NOT_CONSIDER or UNSET. */
  readonly considerForBand3: boolean;
  /** Queue/Classical minPercentTime — the minimum fraction of the award that
   *  must be observed for the program to count as successful. */
  readonly minPercentTime: number;
  /** Resources (observations, groups, targets, attachments and program notes,
   *  combined) currently associated with the program. Read-only — the ODB
   *  maintains it. */
  readonly resourceCount: number;
  /** The cap on that count. Staff may set it below the current count, which
   *  adds nothing and deletes nothing but stops the program growing until the
   *  count drops below the limit. */
  readonly resourceLimit: number;
  readonly privateHeader: boolean;
  /** Names of program users (typically COIs) whose `thesis` flag is set — the
   *  ODB tracks thesis per investigator (ProgramUser.thesis), not per program. */
  readonly thesisInvestigators: readonly string[];
  readonly allocations: readonly Allocation[];
  /** The program's private note (Program.notes, isPrivate = true) — also
   *  visible to staff in Explore. `privateNoteId` is null when no private
   *  note exists yet (create vs update on save). */
  readonly privateNote: string;
  readonly privateNoteId: string | null;
}

// --- Proposals view (ODB Proposal, special types) --------------------------

/** The ScienceSubtypes the Admin "Proposals" view reviews (DD / Fast Turnaround / Poor Weather). */
export type SpecialProposalType = Extract<ScienceSubtype, 'DIRECTORS_TIME' | 'FAST_TURNAROUND' | 'POOR_WEATHER'>;

export const SPECIAL_PROPOSAL_TYPE_LABEL: Record<SpecialProposalType, string> = {
  DIRECTORS_TIME: "Director's Time",
  FAST_TURNAROUND: 'Fast Turnaround',
  POOR_WEATHER: 'Poor Weather',
};

/** One scheduling window for an observation (sc-9621), pre-formatted for
 *  display: "Include 2024-01-30 14:55 UTC through 2024-02-01 00:00 UTC",
 *  "Exclude … forever", or "Include … for 12 h". `inclusion` is kept so the
 *  view can style exclusions distinctly. */
export interface TimingWindowRow {
  readonly inclusion: TimingWindowInclusion;
  readonly label: string;
}

/** One observation row in a proposal/change-request detail table. */
export interface ObservationRow {
  readonly id: string;
  readonly target: string;
  /** RA "02:39:12" / Dec "+10:50:49"; "—" for non-sidereal targets. */
  readonly ra: string;
  readonly dec: string;
  /** Coordinates in degrees for the sc-9243/9244 checks; null for
   *  non-sidereal targets (nothing fixed to cone-search around). */
  readonly raDeg: number | null;
  readonly decDeg: number | null;
  /** ODB ObservingModeType ("GMOS_SOUTH_LONG_SLIT"), driving the checks'
   *  similar-instrument + mode search; null when mode-less. */
  readonly modeType: string | null;
  readonly instrument: string;
  /** Instrument + observing-mode summary, e.g. "GMOS-S, LongSlit". */
  readonly config: string;
  /** Compact conditions, e.g. "IQ<0.8″ / CC70 / SB80 / WV80". */
  readonly conditions: string;
  readonly hours: number;
  /** Scheduling windows for this observation; empty = no timing constraints. */
  readonly windows: readonly TimingWindowRow[];
}

export interface Proposal {
  readonly id: string;
  readonly reference: string; // e.g. "G-2027B-0123"
  /** Semester token from the reference ("2027B"); "—" when unreferenced. */
  readonly semester: string;
  readonly pi: string;
  readonly title: string;
  readonly type: SpecialProposalType;
  /** The call it was submitted to; null when it has none. */
  readonly call: ProposalCall | null;
  readonly status: ProposalStatus;
  readonly abstract: string;
  /** The call's active period (ISO dates); null when the proposal has no call. */
  readonly activePeriod: { readonly start: string; readonly end: string } | null;
  /** The PI's Gemini partner; null for an exchange partner, no partner or none set. */
  readonly piPartner: Partner | null;
  /** Time already allocated, such as a TAC's recommendation. */
  readonly allocations: readonly Allocation[];
  readonly observations: readonly ObservationRow[];
}

// --- Change Requests view (ODB ConfigurationRequest) ----------------------

export interface ChangeRequest {
  readonly id: string;
  readonly programId: string;
  /** Program reference label ("G-2027B-1234-Q"); falls back to the id. */
  readonly programReference: string;
  readonly programTitle: string;
  readonly pi: string;
  readonly status: ConfigurationRequestStatus;
  /** The PI's case for the change. */
  readonly justification: string;
  /** Staff's response to the PI, persisted on the request. Empty when no
   *  response has been recorded. */
  readonly feedback: string;
  /** When the PI submitted the request (ODB Timestamp, ISO-8601 UTC). */
  readonly createdAt: string;
  readonly site: Site;
  /** RA/Dec of the requested configuration's target, formatted for display:
   *  "06:08:31.93" / "-59:32:27.2", or "—" when it has no coordinates. */
  readonly ra: string;
  readonly dec: string;
  /** Degrees for the sc-9243/9244 checks; null for ToO configurations,
   *  which carry no coordinates. */
  readonly raDeg: number | null;
  readonly decDeg: number | null;
  /** ODB ObservingModeType of the requested configuration. */
  readonly modeType: string | null;
  readonly instrument: string; // display label, e.g. "GMOS-S"
  readonly conditions: string; // e.g. "IQ70/CC70/SB80/WV80"
  readonly observationIds: readonly string[];
  readonly observations: readonly ObservationRow[];
}

/** Synthesized status for a program's group of change requests (sc-9094 mockup):
 *  Approved = all approved, Denied = all denied, Open = at least one undecided,
 *  Mixed = a mix of approved and denied with none left open. */
export type ProgramCrStatus = 'Approved' | 'Denied' | 'Open' | 'Mixed';

export interface ProgramWithChangeRequests {
  readonly programId: string;
  /** Program reference label ("G-2027B-1234-Q"); falls back to the id. */
  readonly programReference: string;
  readonly programTitle: string;
  readonly pi: string;
  /** Every site the program's change requests span — a program with both a
   *  GMOS-N and a GMOS-S request covers both, so the site filter matches it at
   *  either (sc-9606). */
  readonly sites: ReadonlySet<Site>;
  readonly status: ProgramCrStatus;
  readonly requests: readonly ChangeRequest[];
}
