import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.89.0'
import { corsHeaders, error, json, responseText } from '../_shared/http.ts'

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return error('Method not allowed', 405)
  try {
    const authorization = request.headers.get('Authorization')
    if (!authorization) return error('Missing authorization', 401)
    const { billId, question, locale = 'es' } = await request.json()
    if (typeof billId !== 'string' || typeof question !== 'string' || !question.trim()) return error('billId and question are required')
    if (question.length > 500) return error('Question is too long')
    const url = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const openaiKey = Deno.env.get('OPENAI_API_KEY')
    if (!openaiKey) return error('Dining assistant is not configured', 503)
    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } })
    const { data: userData, error: userError } = await userClient.auth.getUser()
    if (userError || !userData.user) return error('Unauthorized', 401)
    const { data: summary, error: summaryError } = await userClient.rpc('get_bill_summary', { p_bill_id: billId })
    if (summaryError || !summary) return error('You do not have access to this bill', 403)

    const language = locale === 'en' ? 'English' : 'natural Spanish'
    const prompt = `You are Split la Cuenta's read-only dining assistant. Reply in ${language}. Use ONLY the verified bill context below for amounts, participant totals, allocation state, and fairness. Never invent an amount. Never propose database changes, payment processing, or actions. If the answer is not in context, say what is missing. Be warm, concise, and explain that values are calculated by the bill, not by you.\n\nVERIFIED CONTEXT:\n${JSON.stringify(summary)}\n\nQUESTION:\n${question.trim()}`
    const aiResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { Authorization: `Bearer ${openaiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: Deno.env.get('OPENAI_ASSISTANT_MODEL') ?? 'gpt-4.1-mini', input: prompt, max_output_tokens: 300 }),
    })
    if (!aiResponse.ok) return error('Dining assistant could not answer right now', 502)
    const answer = responseText(await aiResponse.json()).trim()
    return json({ answer: answer || (locale === 'en' ? 'I could not prepare an answer.' : 'No pude preparar una respuesta.') })
  } catch (cause) {
    console.error('dining-assistant failed', cause)
    return error('Could not answer that question', 500)
  }
})
