import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return jsonResponse({ error: 'No autorizado' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const dailyApiKey = Deno.env.get('DAILY_API_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !dailyApiKey) {
    return jsonResponse({ error: 'Falta configuración del servidor para videollamadas.' }, 500);
  }

  try {
    const { appointmentId } = await request.json();
    if (typeof appointmentId !== 'string' || !appointmentId.trim()) {
      return jsonResponse({ error: 'appointmentId es obligatorio.' }, 400);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return jsonResponse({ error: 'Sesión no válida.' }, 401);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: appointment, error: appointmentError } = await admin
      .from('appointments')
      .select('id, request_id, employee_id, expert_id, kind, scheduled_for, meeting_url, meeting_provider, meeting_space_name')
      .eq('id', appointmentId)
      .maybeSingle();

    if (appointmentError) return jsonResponse({ error: 'No se pudo consultar la cita.', detail: appointmentError.message }, 500);
    if (!appointment) return jsonResponse({ error: 'No se encontró la cita.' }, 404);
    let isAssignedExpert = false;
    if (appointment.request_id) {
      const { data: request, error: requestError } = await admin
        .from('care_requests')
        .select('assigned_expert_id')
        .eq('id', appointment.request_id)
        .maybeSingle();
      if (requestError) return jsonResponse({ error: 'No se pudo validar el Care Expert asignado.', detail: requestError.message }, 500);
      isAssignedExpert = request?.assigned_expert_id === user.id;
    }

    if (appointment.employee_id !== user.id && appointment.expert_id !== user.id && !isAssignedExpert) {
      return jsonResponse({ error: 'No tienes acceso a esta cita.' }, 403);
    }
    if (appointment.kind !== 'Videollamada') return jsonResponse({ error: 'La cita no es una videollamada.' }, 400);
    const scheduledAt = new Date(appointment.scheduled_for);
    if (Number.isNaN(scheduledAt.getTime())) return jsonResponse({ error: 'La fecha de la cita no es válida.' }, 400);
    const roomName = `cc-${appointment.id.replaceAll('-', '').slice(0, 24)}`;
    const expiresAt = Math.floor(scheduledAt.getTime() / 1000) + 60 * 60 * 24;

    const dailyResponse = await fetch('https://api.daily.co/v1/rooms', {
      method: 'POST',
      headers: { Authorization: `Bearer ${dailyApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: roomName,
        privacy: 'private',
        properties: {
          exp: expiresAt,
          enable_prejoin_ui: true,
          enable_chat: true,
          enable_screenshare: true,
          start_video_off: false,
          start_audio_off: false,
          eject_at_room_exp: true,
        },
      }),
    });

    let room: { name?: string; url?: string };
    const dailyPayload = await dailyResponse.clone().json().catch(() => null);
    const roomAlreadyExists = dailyResponse.status === 409 ||
      String(dailyPayload?.info ?? dailyPayload?.message ?? '').toLowerCase().includes('already exists');
    if (roomAlreadyExists) {
      const existingResponse = await fetch(`https://api.daily.co/v1/rooms/${encodeURIComponent(roomName)}`, {
        headers: { Authorization: `Bearer ${dailyApiKey}` },
      });
      if (!existingResponse.ok) return jsonResponse({ error: 'Daily no pudo recuperar la sala existente.', detail: await existingResponse.text() }, 502);
      room = await existingResponse.json();
    } else if (!dailyResponse.ok) {
      return jsonResponse({ error: 'Daily no pudo crear la sala.', detail: JSON.stringify(dailyPayload) }, 502);
    } else {
      room = await dailyResponse.json();
    }

    if (!room.url) return jsonResponse({ error: 'Daily respondió sin un enlace de sala.' }, 502);
    const { error: updateError } = await admin
      .from('appointments')
      .update({ meeting_provider: 'daily', meeting_url: room.url, meeting_space_name: room.name ?? roomName })
      .eq('id', appointmentId);
    if (updateError) return jsonResponse({ error: 'La sala se creó, pero no se pudo guardar en la cita.', detail: updateError.message }, 500);

    const actualRoomName = room.name ?? roomName;
    const tokenResponse = await fetch('https://api.daily.co/v1/meeting-tokens', {
      method: 'POST',
      headers: { Authorization: `Bearer ${dailyApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ properties: { room_name: actualRoomName, exp: Math.min(expiresAt, Math.floor(Date.now() / 1000) + 4 * 60 * 60) } }),
    });
    if (!tokenResponse.ok) return jsonResponse({ error: 'Daily no pudo autorizar el acceso a la sala.', detail: await tokenResponse.text() }, 502);
    const tokenData = await tokenResponse.json();
    if (!tokenData?.token) return jsonResponse({ error: 'Daily respondió sin un token de acceso.' }, 502);

    return jsonResponse({ url: room.url, roomName: actualRoomName, token: tokenData.token });
  } catch (error) {
    return jsonResponse({ error: 'Error inesperado al crear la sala.', detail: error instanceof Error ? error.message : String(error) }, 500);
  }
});
