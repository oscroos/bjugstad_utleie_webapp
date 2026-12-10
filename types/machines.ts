// types/machines.ts

export type MachineAgreementMachine = {
    id?: string | number;
    name?: string | null;
    make?: string | null;
};

export type MachineAgreementSummary = {
    id: string;
    customerId?: number | null;
    customerName?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    comment?: string | null;
    projectNumber?: string | null;
    contactPersonName?: string | null;
    contactPersonTelephoneNumber?: string | null;
    contactPersonEmail?: string | null;
    customerContactPersonId?: number | null;
    customerContactPersonName?: string | null;
    customerContactPersonTelephoneNumber?: string | null;
    customerContactPersonEmail?: string | null;
    insuranceIncluded?: boolean | null;
    contractPrice?: boolean | null;
    location?: string | null;
    createdBy?: string | null;
    createdByTelephoneNumber?: string | null;
    machines?: MachineAgreementMachine[] | null;
};

export type MachineProps = {
    id: string | number;
    name: string;
    oem_name: string;
    category: string | null;
    active_agreement_id?: string | null;
    active_agreement?: MachineAgreementSummary | null;
    active_customer_id?: number | null;
    active_customer_name?: string | null;
    oem_id?: string | null;
    serial_number?: string | null;
    // not optional: the server returns either ISO string or null
    last_pos_reported_at: string | null;
};

export type MachineListEntry = MachineProps & {
    lat: number | null;
    lng: number | null;
};

/**
 * A machine as the Kart tab receives it. Every machine is sent once, and empty
 * fields are left out, so the page stays small with a couple of thousand machines.
 */
export type MapMachine = {
    id: string;
    name: string;
    /** The manufacturer, when known. */
    oem?: string;
    category?: string;
    /** Last known position. Both are missing for a machine that has never reported one. */
    lat?: number;
    lng?: number;
    /** When that position was reported, as an ISO time. */
    seenAt?: string;
    /** The active rental agreement the machine is on: an id in MapMachinesPayload.agreements. */
    agreementId?: string;
};

export type MapMachinesPayload = {
    machines: MapMachine[];
    /**
     * The agreements the machines point to, each one once. Empty for super admins,
     * who see every machine without the rental lookup.
     */
    agreements: MachineAgreementSummary[];
};

/** A machine's recent positions, oldest first. */
export type MachineLocationHistory = {
    history: MachinePositionHistoryEntry[];
    /** True when the machine has more positions than were returned; the oldest are left out. */
    truncated: boolean;
};

export type MachinePositionHistoryEntry = {
    id: string;
    source: string;
    reported_at: string;
    received_at: string;
    lat: number;
    lng: number;
    altitude: number | null;
    speed: number | null;
    heading: number | null;
    km: number | null;
};
