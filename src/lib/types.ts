export type Locale = 'es' | 'en'
export type Theme = 'light' | 'dark'
export type Toast = { tone: 'error' | 'success'; message: string } | null

export type Bill = {
  id: string
  host_id: string
  group_id: string | null
  status: 'draft' | 'open' | 'settled' | 'archived'
  restaurant_name: string | null
  restaurant_normalized: string | null
  currency: string
  receipt_path: string | null
  payment_note: string | null
  subtotal_cents: number
  tax_cents: number
  service_charge_cents: number
  discount_cents: number
  tip_cents: number
  total_cents: number
  tip_allocation_method: 'proportional' | 'equal'
  allow_guest_items: boolean
  auto_estimate_rates: boolean
  estimated_tax_rate: number
  estimated_tip_rate: number
  created_at: string
}

export type RecentBill = Pick<Bill, 'id' | 'restaurant_name' | 'currency' | 'total_cents' | 'created_at' | 'status' | 'host_id' | 'group_id' | 'receipt_path'>

export type Group = {
  id: string
  owner_id: string
  name: string
  created_at: string
}

export type GroupAnalyticsRow = {
  group_id: string
  month: string
  bill_count: number
  total_spend_cents: number
  average_bill_cents: number
  average_tip_percent: number | null
}

export type ReceiptMemoryEntry = {
  id: string
  restaurant_normalized: string
  item_normalized: string
  observed_price_cents: number
  currency: string
  observed_at: string
}

export type BillItem = {
  id: string
  bill_id: string
  name: string
  normalized_name: string | null
  quantity: number
  line_total_cents: number
  position: number
  added_by_user_id?: string | null
}

export type Claim = {
  id: string
  item_id: string
  participant_id: string
  claimed_quantity: number
}

export type Participant = {
  id: string
  bill_id: string
  user_id: string | null
  display_name: string
  role: 'host' | 'guest'
  is_paid: boolean
  paid_at: string | null
  joined_at: string
}

export type ActivityEvent = {
  id: number
  bill_id: string
  kind: string
  message_es: string
  message_en: string
  created_at: string
}

export type ParticipantSummary = {
  participant_id: string
  display_name: string
  is_paid?: boolean
  is_offline?: boolean
  item_subtotal_cents: number
  tax_cents?: number
  service_charge_cents?: number
  discount_cents?: number
  tip_cents?: number
  rounding_cents: number
  total_cents: number
}

export type BillSummary = {
  bill: Pick<
    Bill,
    | 'id'
    | 'restaurant_name'
    | 'currency'
    | 'subtotal_cents'
    | 'tax_cents'
    | 'service_charge_cents'
    | 'discount_cents'
    | 'tip_cents'
    | 'total_cents'
  > & { status?: Bill['status'] }
  participants: ParticipantSummary[]
  items: Array<{
    id: string
    name: string
    quantity: number
    claimed_quantity: number
    line_total_cents: number
    state: 'balanced' | 'unclaimed' | 'overclaimed'
  }>
  checks: {
    balanced: boolean
    unclaimed_units: number
    overclaimed_units: number
    items_total_difference_cents: number
    components_difference_cents: number
    participant_total_cents: number
    rounding_cents: number
    difference_cents: number
  }
}

export type ReceiptExtraction = {
  restaurant_name?: string
  currency?: string
  subtotal_cents?: number
  tax_cents?: number
  service_charge_cents?: number
  discount_cents?: number
  tip_cents?: number
  total_cents?: number
  items?: Array<{ name: string; quantity: number; line_total_cents: number }>
  confidence_note?: string
  receipt_path?: string
}

export type BillData = {
  bill: Bill
  items: BillItem[]
  claims: Claim[]
  participants: Participant[]
  activities: ActivityEvent[]
  summary: BillSummary
}
