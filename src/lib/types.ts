export type Locale = 'es' | 'en'

export type Bill = {
  id: string
  host_id: string
  group_id: string | null
  status: 'draft' | 'open' | 'settled' | 'archived'
  restaurant_name: string | null
  restaurant_normalized: string | null
  currency: string
  receipt_path: string | null
  subtotal_cents: number
  tax_cents: number
  service_charge_cents: number
  discount_cents: number
  tip_cents: number
  total_cents: number
  tip_allocation_method: 'proportional' | 'equal'
  created_at: string
}

export type BillItem = {
  id: string
  bill_id: string
  name: string
  normalized_name: string | null
  quantity: number
  line_total_cents: number
  position: number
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
  user_id: string
  display_name: string
  role: 'host' | 'guest'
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

export type BillSummary = {
  bill: Pick<Bill, 'id' | 'restaurant_name' | 'currency' | 'subtotal_cents' | 'tax_cents' | 'service_charge_cents' | 'discount_cents' | 'tip_cents' | 'total_cents'>
  participants: Array<{
    participant_id: string
    display_name: string
    item_subtotal_cents: number
    total_cents: number
    rounding_cents: number
  }>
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
}

export type BillData = {
  bill: Bill
  items: BillItem[]
  claims: Claim[]
  participants: Participant[]
  activities: ActivityEvent[]
  summary: BillSummary
}
