import { ChangeDetectorRef, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService, ProfileRole } from '../../core/services/auth.service';
import { UiService } from '../../core/services/ui.service';
import { SupabaseService } from '../../core/services/supabase.service';
import { FollowupService, PatientFollowup, PatientStatus, FollowupType, FollowupPriority, PATIENT_STATUS_CONFIG, FOLLOWUP_TYPE_CONFIG } from '../../core/services/followup.service';
import { WhatsAppBotService } from '../../core/services/whatsapp-bot.service';

type SupportChannel = 'Chat' | 'Videollamada' | 'Llamada';

type CareMessage = {
  id: string;
  body: string;
  created_at: string;
  sender_id: string;
  sender_name?: string | null;
  kind?: 'client' | 'internal';
};

type CareRequestStatus = 'open' | 'assigned' | 'in_progress' | 'resolved' | 'closed';
type ExpertFilter = 'all' | 'mine' | 'open' | 'unread';
type ExpertAvailability = 'online' | 'busy' | 'away';
type ComposerMode = 'client' | 'internal';

type ExpertRequest = {
  id: string;
  topic: string;
  channel: SupportChannel;
  status: CareRequestStatus;
  created_at: string;
  updated_at: string;
  details: string | null;
  employee_id: string;
  assigned_expert_id: string | null;
  employee_name: string | null;
  employee_email: string | null;
};

type CollaboratorSummary = {
  fullName: string | null;
  email: string | null;
  company: string | null;
  memberRole: string | null;
  location: string | null;
  familyAge: string | null;
  relation: string | null;
  condition: string | null;
  dependencyLevel: string | null;
  preferredContact: string | null;
  supportNetwork: string | null;
  hasTwoFloors: string | null;
  careReceiverName: string | null;
  careReceiverRut: string | null;
  careReceiverBirthDate: string | null;
  careReceiverPhone: string | null;
  healthCoverage: string | null;
  budgetMonthlyMax: number | string | null;
  funding: string | null;
  careType: string | null;
  urgency: string | null;
  notes: string | null;
};

export interface CollaboratorIntakeSummary {
  id: string;
  name: string;
  relation: string;
  condition: string;
  coverage: string;
  createdAt: string;
  raw: any;
}

export interface NewIntakeDraft {
  careReceiverFullName: string;
  careReceiverRut: string;
  careReceiverBirthDate: string;
  careReceiverAge: number | null;
  careReceiverPhone: string;
  careReceiverHealthCoverage: string;
  primaryCondition: string;
  dependencyLevel: string;
  careType: string;
  city: string;
  postalCode: string;
  hasTwoFloors: string;
  supportNetwork: string;
  budgetMonthlyMax: number | null;
  funding: string;
  preferredContact: string;
  urgency: string;
  caregiverName: string;
  caregiverRelation: string;
  notes: string;
}

type QuickReply = {
  label: string;
  body: string;
};

type AttachmentAction = {
  label: string;
  body: string;
};

type AppointmentStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled';

type AppointmentRow = {
  id: string;
  request_id: string | null;
  employee_id: string;
  expert_id: string | null;
  kind: 'Videollamada' | 'Llamada';
  scheduled_for: string;
  notes: string | null;
  status: AppointmentStatus;
  created_at: string;
  meeting_provider?: string | null;
  meeting_url?: string | null;
  meeting_code?: string | null;
  meeting_space_name?: string | null;
};

type AppointmentConfirmation = {
  kind: 'Videollamada' | 'Llamada';
  topic: string;
  scheduledFor: string;
  phone: string | null;
  notes: string | null;
};

type CareTaskStatus = 'pending' | 'in_progress' | 'done';

type CareTaskRow = {
  id: string;
  request_id: string | null;
  employee_id: string;
  created_by: string;
  title: string;
  notes: string | null;
  due_at: string | null;
  priority: 'low' | 'medium' | 'high';
  status: CareTaskStatus;
  created_at: string;
};

export type FollowupTemplateCategory = 'todas' | 'alimentacion' | 'medicacion' | 'animo' | 'movilidad' | 'rutina';

export type FollowupTemplate = {
  id: string;
  category: FollowupTemplateCategory;
  label: string;
  icon: string;
  situation: string;
  patient_status: PatientStatus;
  followup_type: FollowupType;
  getNote: (name: string) => string;
  getInternalNote: (name: string) => string;
};

export const CLINICAL_FOLLOWUP_TEMPLATES: FollowupTemplate[] = [
  // ALIMENTACIÓN
  {
    id: 'comida_rechazo',
    category: 'alimentacion',
    label: 'Rechazo de comida / Almuerzo',
    icon: 'no_meals',
    situation: 'El residente no quiso comer o rechazó el almuerzo',
    patient_status: 'requiere_atencion',
    followup_type: 'presencial',
    getNote: (name) => `Hoy ${name} presentó dificultades con el almuerzo. Mantenemos monitoreo cercano y se le ofreció una alternativa nutritiva y colación para asegurar su ingesta. Se encuentra tranquilo/a.`,
    getInternalNote: (name) => `Situación: ${name} rechaza almuerzo por preferencia alimentaria / inapetencia. Se ofrece colación alternativa e hidratación. Se notifica a nutrición/cocina y se controlará en la cena.`,
  },
  {
    id: 'comida_buena',
    category: 'alimentacion',
    label: 'Excelente ingesta y apetito',
    icon: 'restaurant',
    situation: 'Comió todo su plato con buen apetito',
    patient_status: 'estable',
    followup_type: 'nota_interna',
    getNote: (name) => `Hoy ${name} se alimentó muy bien, completando su comida con excelente apetito y buena hidratación durante la jornada.`,
    getInternalNote: (name) => `Ingesta completa (100%) sin complicaciones de deglución ni incidentes. Buena ingesta de líquidos.`,
  },
  {
    id: 'hidratacion_control',
    category: 'alimentacion',
    label: 'Control de hidratación',
    icon: 'water_drop',
    situation: 'Monitoreo y refuerzo de ingesta de líquidos',
    patient_status: 'estable',
    followup_type: 'nota_interna',
    getNote: (name) => `Se reforzó la ingesta de líquidos de ${name} durante el día, manteniéndose con muy buena hidratación y confort.`,
    getInternalNote: (name) => `Ingesta de líquidos guiada cumplida (~1.5L). Mucosas hidratadas, sin signos de deshidratación.`,
  },

  // MEDICACIÓN Y SALUD
  {
    id: 'medicacion_ok',
    category: 'medicacion',
    label: 'Medicación administrada',
    icon: 'medication',
    situation: 'Pauta de fármacos tomada sin problemas',
    patient_status: 'estable',
    followup_type: 'nota_interna',
    getNote: (name) => `La pauta de medicamentos de hoy para ${name} fue administrada con total normalidad según lo indicado por su médico.`,
    getInternalNote: (name) => `Administración de fármacos según horario de receta. Sin rechazo ni efectos adversos inmediatos.`,
  },
  {
    id: 'signos_vitales',
    category: 'medicacion',
    label: 'Control de signos vitales',
    icon: 'health_and_safety',
    situation: 'Control preventivo de presión, pulso y saturación',
    patient_status: 'estable',
    followup_type: 'nota_interna',
    getNote: (name) => `Realizamos control de signos vitales de rutina a ${name}. Sus parámetros se mantienen estables y en rangos normales.`,
    getInternalNote: (name) => `PA, pulso, SatO2 y temperatura dentro de rangos normales. Parámetros estables.`,
  },
  {
    id: 'molestia_dolor',
    category: 'medicacion',
    label: 'Molestia física / Dolor leve',
    icon: 'healing',
    situation: 'Manifiesta dolor o molestia que requiere asistencia',
    patient_status: 'requiere_atencion',
    followup_type: 'presencial',
    getNote: (name) => `Hoy ${name} presentó una molestia leve. Nuestro equipo le brindó asistencia y medidas de confort inmediatas, encontrándose ahora en reposo tranquilo/a.`,
    getInternalNote: (name) => `Refiere molestia / dolor leve. Se aplican medidas de confort y analgesia SOS prescrita. En observación médica.`,
  },

  // ÁNIMO Y DESCANSO
  {
    id: 'animo_positivo',
    category: 'animo',
    label: 'Ánimo alegre y sociable',
    icon: 'sentiment_very_satisfied',
    situation: 'Muy buen estado de ánimo, sociable y comunicativo',
    patient_status: 'mejorando',
    followup_type: 'presencial',
    getNote: (name) => `${name} tuvo un día muy alegre y positivo, compartiendo con entusiasmo en sus actividades cotidianas.`,
    getInternalNote: (name) => `Excelente interacción social, colaborador/a y comunicativo/a con cuidadores y pares.`,
  },
  {
    id: 'animo_decaido',
    category: 'animo',
    label: 'Ánimo decaído / Cansancio',
    icon: 'sentiment_dissatisfied',
    situation: 'Cansancio inusual o necesidad de apoyo emocional',
    patient_status: 'requiere_atencion',
    followup_type: 'presencial',
    getNote: (name) => `Hoy ${name} se sintió un poco más cansado/a de lo habitual. El equipo le brindó espacios de descanso y contención afectiva personalizada.`,
    getInternalNote: (name) => `Desánimo o cansancio mayor al habitual. Sin fiebre ni dolor agudo. Se prioriza descanso y contención.`,
  },
  {
    id: 'buen_sueno',
    category: 'animo',
    label: 'Buen descanso nocturno',
    icon: 'bedtime',
    situation: 'Durmió bien sin interrupciones',
    patient_status: 'estable',
    followup_type: 'nota_interna',
    getNote: (name) => `${name} tuvo una noche de descanso continuo y reparador, amaneciendo con buena energía para sus rutinas.`,
    getInternalNote: (name) => `Sueño tranquilo de 7-8 hrs sin episodios de agitación ni despertares nocturnos frecuentes.`,
  },

  // MOVILIDAD
  {
    id: 'kine_movilidad',
    category: 'movilidad',
    label: 'Kinesiología / Caminata',
    icon: 'directions_walk',
    situation: 'Ejercicios de movilidad física completados',
    patient_status: 'mejorando',
    followup_type: 'presencial',
    getNote: (name) => `${name} completó con éxito su rutina de movilidad y caminata del día, con muy buena disposición y esfuerzo.`,
    getInternalNote: (name) => `Sesión de kinesiología / marcha asistida realizada. Buena tolerancia muscular y cardiovascular.`,
  },
  {
    id: 'marcha_asistida',
    category: 'movilidad',
    label: 'Asistencia en traslados',
    icon: 'assist_walker',
    situation: 'Refuerzo de precaución y apoyo al caminar',
    patient_status: 'requiere_atencion',
    followup_type: 'presencial',
    getNote: (name) => `Reforzamos el protocolo de asistencia en desplazamientos de ${name} para asegurar su máxima comodidad y prevenir caídas.`,
    getInternalNote: (name) => `Marcha más lenta o inestable. Se refuerza supervisión estrecha en bipedestación y traslados cama-sillón.`,
  },

  // RUTINA Y SEGUIMIENTO
  {
    id: 'rutina_estable',
    category: 'rutina',
    label: 'Día tranquilo y estable',
    icon: 'favorite',
    situation: 'Jornada normal y sin novedades',
    patient_status: 'estable',
    followup_type: 'nota_interna',
    getNote: (name) => `Conversamos hoy y ${name} se encuentra muy estable, tranquilo/a y con su plan de cuidado al día.`,
    getInternalNote: (name) => `Rutina diaria cumplida sin novedades ni incidentes. Mantenemos el plan actual.`,
  },
  {
    id: 'consulta_realizada',
    category: 'rutina',
    label: 'Llamada de seguimiento realizada',
    icon: 'phone_in_talk',
    situation: 'Contacto y retroalimentación con el familiar',
    patient_status: 'estable',
    followup_type: 'llamada',
    getNote: (name) => `Realizamos la consulta de seguimiento programada para revisar las necesidades y cuidados de ${name}. Todo se mantiene en orden.`,
    getInternalNote: (name) => `Consulta telefónica completada con familiar/colaborador. Se resuelven dudas y se acuerdan próximos pasos.`,
  },
];

@Component({
  selector: 'app-care-experts',
  templateUrl: './care-experts.page.html',
  styleUrls: ['./care-experts.page.scss'],
})
export class CareExpertsPage implements OnInit, OnDestroy {
  @ViewChild('messagesViewport') private messagesViewport?: ElementRef<HTMLElement>;

  public channel: SupportChannel = 'Videollamada';
  public topic = 'Orientación general';
  public details = '';
  public advisorStep = 1;
  public profileRole: ProfileRole | null = null;
  public expertMode = false;
  public hasBenefitAccess = false;

  public loading = false;
  public error: string | null = null;
  public activeRequestId: string | null = null;
  public activeRequestChannel: SupportChannel | null = null;
  public messages: CareMessage[] = [];
  public messageDraft = '';
  public typingLabel: string | null = null;
  public expertRequests: ExpertRequest[] = [];
  public selectedRequest: ExpertRequest | null = null;
  public statusDraft: CareRequestStatus = 'open';
  public searchTerm = '';
  public requestFilter: ExpertFilter = 'all';
  public expertActiveFilter: ExpertFilter = 'all';
  public availability: ExpertAvailability = 'online';
  public showExpertMenu = false;
  public showHistory = false;
  public showQuickReplies = false;
  public showAttachmentMenu = false;
  public composerMode: ComposerMode = 'client';
  public selectedCollaborator: CollaboratorSummary | null = null;
  public collaboratorIntakes: CollaboratorIntakeSummary[] = [];
  public selectedIntakeId: string | null = null;
  public selectedCollaboratorCompanyId: string | null = null;
  public showNewIntakeModal = false;
  public savingIntake = false;
  public newIntakeDraft: NewIntakeDraft = this.createDefaultIntakeDraft();
  private cachedProfile: any = null;
  private cachedCompany: string | null = null;
  private cachedMemberRole: string | null = null;
  public showContextSheet = false;
  public showChat = false;
  public copiedMeetingId: string | null = null;
  public selectedHistory: ExpertRequest[] = [];
  public selectedTags: string[] = [];
  public employeeAppointments: AppointmentRow[] = [];
  public employeeTasks: CareTaskRow[] = [];
  public saving = false;
  public selectedAppointments: AppointmentRow[] = [];
  public appointmentDate = '';
  public appointmentTime = '';
  public appointmentKind: 'Videollamada' | 'Llamada' = 'Videollamada';
  public appointmentNotes = '';
  public appointmentPhone = '';
  public appointmentConfirmation: AppointmentConfirmation | null = null;
  public appointmentDetailsStep = false;
  public bookedAppointmentSlots = new Set<string>();
  public loadingAppointmentSlots = false;
  public taskDraftTitle = '';
  public taskDraftDueDate = '';
  public readonly minAppointmentDate = new Date().toISOString().slice(0, 10);
  public readonly maxAppointmentDate = new Date(
    new Date().getFullYear(),
    new Date().getMonth() + 2,
    0
  )
    .toISOString()
    .slice(0, 10);
  public readonly appointmentCalendarValue = this.minAppointmentDate;
  public resolvedToday = 0;
  public averageResponseMinutes = 0;
  public overdueAppointmentsByRequestId: Record<string, number> = {};
  public overdueTasksByRequestId: Record<string, number> = {};
  public readonly appointmentVideoSlots = [
    '09:00',
    '09:30',
    '10:00',
    '10:30',
    '11:00',
    '11:30',
    '12:00',
    '12:30',
    '13:00',
    '13:30',
    '14:00',
    '14:30',
    '15:00',
    '15:30',
    '16:00',
    '16:30',
    '17:00',
    '17:30',
  ];
  public readonly appointmentCallSlots = [
    '08:30',
    '09:00',
    '09:30',
    '10:00',
    '10:30',
    '11:00',
    '11:30',
    '12:00',
    '12:30',
    '13:00',
    '15:30',
    '16:00',
    '16:30',
    '17:00',
    '17:30',
    '18:00',
    '18:30',
    '19:00',
  ];

  public readonly topics = [
    'Orientación general',
    'Residencias y opciones',
    'Apoyo emocional',
  ] as const;

  public readonly expertFilterOptions: { value: ExpertFilter; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'mine', label: 'Mis Casos' },
    { value: 'open', label: 'Abiertos' },
  ];

  public readonly expertStatuses: CareRequestStatus[] = [
    'open',
    'assigned',
    'in_progress',
    'resolved',
    'closed',
  ];

  public readonly availableTags = ['Urgente', 'Residencia', 'Apoyo emocional', 'Presupuesto', 'Seguimiento'];
  public readonly quickReplies: QuickReply[] = [
    {
      label: 'Bienvenida',
      body: 'Hola, soy tu Care Expert asignado. Ya revisé tu caso y te ayudaré con los siguientes pasos.',
    },
    {
      label: 'Solicitud de antecedentes',
      body: 'Para orientarte mejor, necesito confirmar presupuesto estimado, ubicación y nivel de apoyo requerido.',
    },
    {
      label: 'Siguiente paso',
      body: 'Te propongo avanzar con una evaluación inicial y luego revisar opciones concretas según tu necesidad.',
    },
  ];
  public readonly attachmentActions: AttachmentAction[] = [
    { label: 'Ficha de evaluación', body: 'Adjunto ficha de evaluación inicial para completar en la siguiente interacción.' },
    { label: 'Checklist inicial', body: 'Comparto checklist inicial con los datos que necesito para avanzar con la orientación.' },
    { label: 'Guía de documentos', body: 'Adjunto listado de documentos sugeridos para continuar con la gestión.' },
  ];

  // Followup tracking
  public latestFollowup: PatientFollowup | null = null;
  public requestFollowups: PatientFollowup[] = [];
  public loadingFollowups = false;
  public savingFollowup = false;
  public showFollowupForm = false;
  public followupDraft = this.createDefaultFollowupDraft();
  public isCustomStatus = false;
  public customStatusText = '';

  public get appointmentTimeSlots(): string[] {
    return this.appointmentKind === 'Llamada' ? this.appointmentCallSlots : this.appointmentVideoSlots;
  }

  public get visibleAppointmentTimeSlots(): string[] {
    return this.appointmentTimeSlots.filter((slot) => !this.isAppointmentSlotPast(slot));
  }

  public isAppointmentSlotBooked(slot: string): boolean {
    return this.bookedAppointmentSlots.has(slot);
  }

  public isAppointmentSlotPast(slot: string): boolean {
    if (!this.appointmentDate) return false;
    const scheduledFor = new Date(`${this.appointmentDate}T${slot}:00`);
    return Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now();
  }

  public isAppointmentSlotUnavailable(slot: string): boolean {
    return this.isAppointmentSlotBooked(slot) || this.isAppointmentSlotPast(slot);
  }

  public appointmentSlotStatus(slot: string): string | null {
    if (this.isAppointmentSlotBooked(slot)) return 'Ocupado';
    return null;
  }

  public get canScheduleAppointment(): boolean {
    return this.channel === 'Videollamada' || this.channel === 'Llamada';
  }

  public get hasActiveChatRequest(): boolean {
    return !!this.activeRequestId && this.activeRequestChannel === 'Chat';
  }

  public get totalAdvisorSteps(): number {
    return 3;
  }

  public get advisorProgressPercent(): number {
    return Math.round((this.advisorStep / this.totalAdvisorSteps) * 100);
  }

  public get advisorCurrentStepLabel(): string {
    return `Paso ${this.advisorStep} de ${this.totalAdvisorSteps}`;
  }

  public get advisorPrimaryButtonLabel(): string {
    if (this.advisorStep < this.totalAdvisorSteps) return 'Continuar';
    if (this.channel === 'Chat') return this.loading ? 'Creando chat...' : 'Iniciar chat';
    return this.loading ? 'Confirmando...' : `Confirmar ${this.channel === 'Videollamada' ? 'videollamada' : 'llamada'}`;
  }

  public get advisorVisualTitle(): string {
    if (this.advisorStep === 1) {
      return 'Cuéntanos qué tipo de apoyo necesitas';
    }

    if (this.channel === 'Chat') {
      return 'Un Care Expert responderá por chat en la misma página';
    }

    if (this.channel === 'Videollamada') {
      return 'Agenda una videollamada y revisa tu acceso desde próximas citas';
    }

    return 'Reserva una llamada y deja el contexto para aprovechar mejor el tiempo';
  }

  public get advisorVisualBody(): string {
    if (this.advisorStep === 1) {
      return 'Elige el canal, tema y tipo de acompañamiento. El flujo te guía paso a paso para que no tengas que resolver todo de una sola vez.';
    }

    if (this.channel === 'Chat') {
      return 'Ideal para orientación inicial, dudas rápidas y seguimiento escrito con historial dentro de la plataforma.';
    }

    if (this.channel === 'Videollamada') {
      return 'Perfecto para revisar opciones con más contexto, conversar cara a cara y avanzar con una recomendación guiada.';
    }

    return 'Útil cuando prefieres coordinación por voz o necesitas ordenar próximos pasos con una llamada breve.';
  }

  public get advisorVisualNote(): string {
    if (this.advisorStep === 3 && this.channel === 'Chat') {
      return 'Al confirmar, el chat quedará abierto debajo para continuar la conversación.';
    }

    if (this.advisorStep === 3 && this.canScheduleAppointment) {
      return 'Al confirmar, la cita quedará en próximas citas y desde ahí verás el acceso cuando corresponda.';
    }

    return 'La información que compartes es confidencial y solo se usa para preparar la orientación adecuada.';
  }

  public get advisorVisualAccent(): 'chat' | 'video' | 'call' {
    if (this.channel === 'Videollamada') return 'video';
    if (this.channel === 'Llamada') return 'call';
    return 'chat';
  }

  private realtimeChannel: any | null = null;
  private appointmentsRealtimeChannel: any | null = null;
  public appointmentConflictNotice: string | null = null;
  public notifyByEmail: boolean = true;
  private typingTimeout: ReturnType<typeof setTimeout> | null = null;
  private stopTypingTimeout: ReturnType<typeof setTimeout> | null = null;
  private readonly allowedRoles: ProfileRole[] = ['employee', 'company_admin', 'care_expert', 'admin'];

  constructor(
    public readonly auth: AuthService,
    private readonly supabase: SupabaseService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    public readonly ui: UiService,
    private readonly cdr: ChangeDetectorRef,
    private readonly zone: NgZone,
    private readonly followupService: FollowupService,
    public readonly whatsappBot: WhatsAppBotService,
  ) {}

  public ngOnInit(): void {
    void this.bootstrap();
  }

  public ngOnDestroy(): void {
    if (this.typingTimeout) clearTimeout(this.typingTimeout);
    if (this.stopTypingTimeout) clearTimeout(this.stopTypingTimeout);
    void this.teardownRealtime();
    void this.teardownAppointmentsRealtime();
  }

  public async startRequest(): Promise<void> {
    if (this.expertMode) return;
    if (!this.ensureBenefitAccess()) return;
    if (this.channel !== 'Chat') {
      alert('Por ahora solo está disponible el canal Chat (demo).');
      return;
    }

    const user = this.auth.user;
    if (!user) {
      await this.router.navigateByUrl('/login');
      return;
    }

    const firstMessage = this.details.trim();
    if (!firstMessage) {
      alert('Cuéntanos tu situación (no puede estar vacío).');
      return;
    }

    this.error = null;
    this.saving = true;
    try {
      const { data: requestRow, error: requestError } = await this.supabase.client
        .from('care_requests')
        .insert({
          employee_id: user.id,
          channel: this.channel,
          topic: this.topic,
          details: firstMessage,
        })
        .select('id')
        .single();

      if (requestError) throw requestError;

      this.activeRequestId = requestRow.id as string;
      this.activeRequestChannel = 'Chat';

      const { error: messageError } = await this.supabase.client.from('care_messages').insert({
        request_id: this.activeRequestId,
        sender_id: user.id,
        body: firstMessage,
      });
      if (messageError) throw messageError;

      this.details = '';
      await this.loadMessages();
      await this.setupRealtime();
    } catch (err: any) {
      console.error(err);
      this.error = this.formatCareRequestError(err);
    } finally {
      this.saving = false;
    }
  }

  public selectChannel(channel: SupportChannel): void {
    this.channel = channel;
    this.appointmentConfirmation = null;
    this.appointmentDetailsStep = false;
    if (channel === 'Videollamada' || channel === 'Llamada') {
      this.appointmentKind = channel;
      if (this.appointmentTime && !this.appointmentTimeSlots.includes(this.appointmentTime)) {
        this.appointmentTime = '';
      }
      void this.loadBookedAppointmentSlots();
    }
  }

  public selectTopic(topic: string): void {
    this.topic = topic;
  }

  public previousAdvisorStep(): void {
    if (this.advisorStep === 2 && this.appointmentDetailsStep) {
      this.appointmentDetailsStep = false;
      return;
    }

    this.advisorStep = Math.max(1, this.advisorStep - 1);
  }

  public async advanceAdvisorStep(): Promise<void> {
    if (this.advisorStep < this.totalAdvisorSteps) {
      if (!this.canAdvanceFromCurrentStep()) return;
      if (this.advisorStep === 2 && this.canScheduleAppointment && !this.appointmentDetailsStep) {
        this.appointmentDetailsStep = true;
        return;
      }
      this.advisorStep += 1;
      return;
    }

    if (this.channel === 'Chat') {
      await this.startRequest();
      return;
    }

    await this.scheduleAppointment();
  }

  public onAppointmentKindChange(kind: 'Videollamada' | 'Llamada'): void {
    this.appointmentKind = kind;
    this.channel = kind;
    this.appointmentDetailsStep = false;
    if (this.appointmentTime && !this.appointmentTimeSlots.includes(this.appointmentTime)) {
      this.appointmentTime = '';
    }
    void this.loadBookedAppointmentSlots();
  }

  public onAppointmentDateChange(value: string | null | undefined): void {
    this.appointmentDate = value ? String(value).slice(0, 10) : '';
    this.appointmentTime = '';
    this.appointmentDetailsStep = false;
    void this.loadBookedAppointmentSlots();
  }

  public dismissAppointmentConfirmation(): void {
    this.appointmentConfirmation = null;
  }

  public appointmentStatusLabel(status: AppointmentStatus): string {
    switch (status) {
      case 'confirmed':
        return 'Confirmada';
      case 'completed':
        return 'Completada';
      case 'cancelled':
        return 'Cancelada';
      default:
        return 'Agendada';
    }
  }

  public isAppointmentOverdue(appointment: AppointmentRow): boolean {
    const activeStatus = appointment.status === 'scheduled' || appointment.status === 'confirmed';
    return activeStatus && new Date(appointment.scheduled_for).getTime() < Date.now();
  }

  public hasOverdueAppointments(requestId: string | null | undefined): boolean {
    if (!requestId) return false;
    return (this.overdueAppointmentsByRequestId[requestId] ?? 0) > 0;
  }

  public hasOverdueTasks(requestId: string | null | undefined): boolean {
    if (!requestId) return false;
    return (this.overdueTasksByRequestId[requestId] ?? 0) > 0;
  }

  public isRequestStale(request: ExpertRequest | null | undefined): boolean {
    if (!request) return false;
    if (request.status === 'resolved' || request.status === 'closed') return false;

    const lastActivityAt = new Date(request.updated_at || request.created_at).getTime();
    const staleAfterHours = 24;
    return Date.now() - lastActivityAt >= staleAfterHours * 60 * 60 * 1000;
  }

  public requestNeedsAttention(request: ExpertRequest | null | undefined): boolean {
    if (!request?.id) return false;
    return this.hasOverdueAppointments(request.id) || this.hasOverdueTasks(request.id) || this.isRequestStale(request);
  }

  public requestAttentionLabel(request: ExpertRequest | null | undefined): string {
    if (!request?.id) return '';
    const overdueAppointments = this.overdueAppointmentsByRequestId[request.id] ?? 0;
    const overdueTasks = this.overdueTasksByRequestId[request.id] ?? 0;
    const stale = this.isRequestStale(request);

    if (overdueAppointments && overdueTasks) return 'Seguimiento vencido';
    if (overdueAppointments) return overdueAppointments === 1 ? 'Cita vencida' : `${overdueAppointments} citas vencidas`;
    if (overdueTasks) return overdueTasks === 1 ? 'Tarea vencida' : `${overdueTasks} tareas vencidas`;
    if (stale) {
      const lastActivityAt = new Date(request.updated_at || request.created_at).getTime();
      const elapsedDays = Math.max(1, Math.floor((Date.now() - lastActivityAt) / (24 * 60 * 60 * 1000)));
      return elapsedDays === 1 ? 'Sin seguimiento desde ayer' : `Sin seguimiento hace ${elapsedDays} días`;
    }
    return '';
  }

  public taskStatusLabel(status: CareTaskStatus): string {
    switch (status) {
      case 'in_progress':
        return 'En progreso';
      case 'done':
        return 'Hecha';
      default:
        return 'Pendiente';
    }
  }

  public taskRequestLabel(task: CareTaskRow): string {
    if (!task.request_id) return 'Tarea personal';
    if (task.request_id === this.activeRequestId) return 'Asociada a este caso';
    return 'Asociada a otra solicitud';
  }

  public hasMeetingLink(appointment: AppointmentRow): boolean {
    return !!appointment.meeting_url && appointment.kind === 'Videollamada';
  }

  public getAppointmentPhone(appointment: AppointmentRow): string | null {
    if (!appointment?.notes) return null;
    const match = appointment.notes.match(/Telefono de contacto:\s*([+\d\s-]+)/i);
    return match ? match[1].trim() : null;
  }

  public get nextAppointment(): AppointmentRow | null {
    const now = Date.now();
    return (
      this.employeeAppointments
        .filter(
          (appointment) =>
            (appointment.status === 'scheduled' || appointment.status === 'confirmed') &&
            new Date(appointment.scheduled_for).getTime() >= now
        )
        .sort((left, right) => new Date(left.scheduled_for).getTime() - new Date(right.scheduled_for).getTime())[0] ??
      null
    );
  }

  public get visibleEmployeeTasks(): CareTaskRow[] {
    const currentRequestId = this.activeRequestId;
    return [...this.employeeTasks].sort((left, right) => {
      const leftCurrent = left.request_id && left.request_id === currentRequestId ? 1 : 0;
      const rightCurrent = right.request_id && right.request_id === currentRequestId ? 1 : 0;
      if (leftCurrent !== rightCurrent) return rightCurrent - leftCurrent;
      if (left.status !== right.status) {
        const weight: Record<CareTaskStatus, number> = { pending: 0, in_progress: 1, done: 2 };
        return weight[left.status] - weight[right.status];
      }
      return new Date(left.created_at).getTime() - new Date(right.created_at).getTime();
    });
  }

  public get selectedPrimaryAppointment(): AppointmentRow | null {
    return (
      this.selectedAppointments.find(
        (appointment) =>
          (appointment.status === 'scheduled' || appointment.status === 'confirmed') && this.hasMeetingLink(appointment)
      ) ??
      this.selectedAppointments.find(
        (appointment) => appointment.status === 'scheduled' || appointment.status === 'confirmed'
      ) ??
      this.selectedAppointments[0] ??
      null
    );
  }

  public async addTask(): Promise<void> {
    const user = this.auth.user;
    const title = this.taskDraftTitle.trim();
    if (!user || !title) return;

    this.loading = true;
    try {
      const dueAt = this.taskDraftDueDate ? new Date(`${this.taskDraftDueDate}T23:59:00`).toISOString() : null;
      const { error } = await this.supabase.client.from('care_tasks').insert({
        request_id: this.activeRequestId,
        employee_id: user.id,
        created_by: user.id,
        title,
        due_at: dueAt,
        priority: 'medium',
        status: 'pending',
      } as any);
      if (error) throw error;

      this.taskDraftTitle = '';
      this.taskDraftDueDate = '';
      await this.loadEmployeeTasks();
    } catch (err: any) {
      alert(err?.message ?? 'No se pudo crear la tarea.');
    } finally {
      this.loading = false;
    }
  }

  public async updateTaskStatus(task: CareTaskRow, status: CareTaskStatus): Promise<void> {
    const { error } = await this.supabase.client.from('care_tasks').update({ status }).eq('id', task.id);
    if (error) {
      alert(error.message);
      return;
    }
    await this.loadEmployeeTasks();
  }

  public async removeTask(task: CareTaskRow): Promise<void> {
    const { error } = await this.supabase.client.from('care_tasks').delete().eq('id', task.id);
    if (error) {
      alert(error.message);
      return;
    }
    await this.loadEmployeeTasks();
  }

  public async scheduleAppointment(): Promise<void> {
    if (this.expertMode) return;
    if (!this.ensureBenefitAccess()) return;

    const user = this.auth.user;
    if (!user) {
      await this.router.navigateByUrl('/login');
      return;
    }

    if (!this.appointmentDate || !this.appointmentTime) {
      alert('Selecciona día y hora.');
      return;
    }

    const phone = this.appointmentPhone.trim();
    if (this.appointmentKind === 'Llamada' && !phone) {
      alert('Ingresa un telefono de contacto para la llamada.');
      return;
    }

    await this.loadBookedAppointmentSlots();
    if (this.isAppointmentSlotBooked(this.appointmentTime)) {
      alert('Ese horario ya fue reservado. Elige otra hora.');
      this.appointmentTime = '';
      this.appointmentDetailsStep = false;
      return;
    }

    const scheduledFor = new Date(`${this.appointmentDate}T${this.appointmentTime}:00`);
    if (Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now()) {
      alert('La cita debe quedar agendada en una fecha futura.');
      return;
    }

    this.loading = true;
    try {
      const notes = this.buildAppointmentNotes(phone);
      const requestSummary = this.details.trim() || this.appointmentNotes.trim() || `Solicitud para ${this.appointmentKind.toLowerCase()}`;

      let requestId: string;
      let appointmentId: string;

      // 1. Intentar la reserva atómica con RPC en PostgreSQL
      const { data: rpcData, error: rpcError } = await this.supabase.client.rpc('book_appointment', {
        p_employee_id: user.id,
        p_channel: this.appointmentKind,
        p_topic: this.topic,
        p_details: requestSummary,
        p_scheduled_for: scheduledFor.toISOString(),
        p_notes: notes,
      });

      if (rpcError) {
        // Si la función RPC aún no está creada en Supabase (código 42883 o función no encontrada), usamos el fallback seguro
        const rpcNotFound = rpcError.code === '42883' ||
                            rpcError.code === 'PGRST202' ||
                            (typeof rpcError.message === 'string' && rpcError.message.toLowerCase().includes('book_appointment'));

        if (rpcNotFound) {
          const fallback = await this.bookAppointmentFallback(user.id, requestSummary, scheduledFor, notes);
          requestId = fallback.requestId;
          appointmentId = fallback.appointmentId;
        } else {
          throw rpcError;
        }
      } else {
        const res = rpcData as { request_id: string; appointment_id: string };
        requestId = res.request_id;
        appointmentId = res.appointment_id;
      }

      this.activeRequestId = requestId;
      this.activeRequestChannel = this.appointmentKind;

      if (this.appointmentKind === 'Videollamada' && appointmentId) {
        const { error: meetingError } = await this.createDailyRoomForAppointment(appointmentId);
        if (meetingError) {
          alert(`La cita se creó, pero no se pudo generar la sala de videollamada. ${meetingError}`);
        }
      }

      this.appointmentConfirmation = {
        kind: this.appointmentKind,
        topic: this.topic,
        scheduledFor: scheduledFor.toISOString(),
        phone: this.appointmentKind === 'Llamada' ? phone : null,
        notes,
      };
      this.appointmentDate = '';
      this.appointmentTime = '';
      this.appointmentNotes = '';
      this.appointmentPhone = '';
      this.appointmentDetailsStep = false;
      this.details = '';
      this.advisorStep = 1;
      await this.loadEmployeeAppointments();
    } catch (err: any) {
      const message = typeof err?.message === 'string' ? err.message : '';
      const details = typeof err?.details === 'string' ? err.details : '';
      const isConflict = message.includes('SLOT_ALREADY_BOOKED') ||
                         message.includes('uq_appointments_active_kind_slot') ||
                         message.includes('duplicate key') ||
                         details.includes('SLOT_ALREADY_BOOKED');

      if (isConflict) {
        alert('⚠️ ¡Ups! Este horario acaba de ser reservado por otro usuario hace un instante.\n\nHemos actualizado la disponibilidad en pantalla. Por favor, selecciona otro horario disponible.');
        await this.loadBookedAppointmentSlots();
        this.appointmentTime = '';
        this.appointmentDetailsStep = false;
        this.cdr.detectChanges();
      } else {
        alert(err?.message ?? 'No se pudo agendar la hora.');
      }
    } finally {
      this.loading = false;
    }
  }

  private async bookAppointmentFallback(
    userId: string,
    requestSummary: string,
    scheduledFor: Date,
    notes: string | null
  ): Promise<{ requestId: string; appointmentId: string }> {
    const { data: requestRow, error: requestError } = await this.supabase.client
      .from('care_requests')
      .insert({
        employee_id: userId,
        channel: this.appointmentKind,
        topic: this.topic,
        details: requestSummary,
      })
      .select('id')
      .single();

    if (requestError) throw requestError;
    const requestId = requestRow.id as string;

    const { data: appointmentRow, error: appointmentError } = await this.supabase.client
      .from('appointments')
      .insert({
        request_id: requestId,
        employee_id: userId,
        expert_id: null,
        kind: this.appointmentKind,
        scheduled_for: scheduledFor.toISOString(),
        notes,
        created_by: userId,
      })
      .select('id')
      .single<{ id: string }>();

    if (appointmentError) {
      // Revertimos la solicitud huérfana para no dejar registros inconsistentes en la BD
      try {
        await this.supabase.client.from('care_requests').delete().eq('id', requestId);
      } catch {
        // ignore rollback error
      }
      throw appointmentError;
    }

    return { requestId, appointmentId: appointmentRow.id };
  }

  public selectAppointmentTime(slot: string): void {
    if (this.isAppointmentSlotUnavailable(slot)) return;
    this.appointmentTime = slot;
    this.appointmentDetailsStep = false;
  }

  private async loadBookedAppointmentSlots(): Promise<void> {
    this.bookedAppointmentSlots = new Set<string>();
    if (!this.appointmentDate || !this.canScheduleAppointment) return;

    this.loadingAppointmentSlots = true;
    try {
      const { data, error } = await this.supabase.client.rpc('get_booked_appointment_slots', {
        target_date: this.appointmentDate,
        target_kind: this.appointmentKind,
      });

      if (error) throw error;
      const slots = ((data ?? []) as Array<{ slot?: string | null }>)
        .map((row) => row.slot)
        .filter((slot): slot is string => !!slot);
      this.bookedAppointmentSlots = new Set(slots);

      if (this.appointmentTime && this.bookedAppointmentSlots.has(this.appointmentTime)) {
        this.appointmentTime = '';
        this.appointmentDetailsStep = false;
      }
      if (this.appointmentTime && this.isAppointmentSlotPast(this.appointmentTime)) {
        this.appointmentTime = '';
        this.appointmentDetailsStep = false;
      }
    } catch {
      this.bookedAppointmentSlots = new Set<string>();
    } finally {
      this.loadingAppointmentSlots = false;
    }
  }

  public openMeeting(appointment: AppointmentRow): void {
    if (!appointment.meeting_url) return;
    void this.openAuthorizedDailyMeeting(appointment.id, appointment.meeting_url);
  }

  private async openAuthorizedDailyMeeting(appointmentId: string, roomUrl: string): Promise<void> {
    const { data, error } = await this.getDailyMeetingAccess(appointmentId);
    if (error || !data?.token) {
      alert(error || 'La función create-daily-room aún no devuelve un token. Despliégala de nuevo en Supabase y vuelve a intentarlo.');
      return;
    }
    const joinUrl = new URL(roomUrl);
    joinUrl.searchParams.set('t', data.token);
    window.open(joinUrl.toString(), '_blank', 'noopener,noreferrer');
  }

  public async copyMeetingLink(appointment: AppointmentRow): Promise<void> {
    if (!appointment.meeting_url) return;
    try {
      await navigator.clipboard.writeText(appointment.meeting_url);
      this.copiedMeetingId = appointment.id;
      setTimeout(() => {
        if (this.copiedMeetingId === appointment.id) this.copiedMeetingId = null;
      }, 2500);
    } catch {
      window.prompt('Copia el enlace de la reunión:', appointment.meeting_url);
    }
  }

  public toggleChat(): void {
    this.showChat = !this.showChat;
  }

  public openContextSheet(): void {
    this.showContextSheet = true;
  }

  public closeContextSheet(): void {
    this.showContextSheet = false;
  }

  public advisorSummaryValue(field: 'channel' | 'topic' | 'details' | 'date' | 'time' | 'phone'): string {
    switch (field) {
      case 'channel':
        return this.channel;
      case 'topic':
        return this.topic;
      case 'details':
        return this.details.trim() || 'Sin contexto adicional por ahora.';
      case 'date':
        return this.appointmentDate || 'No seleccionado';
      case 'time':
        return this.appointmentTime || 'No seleccionado';
      case 'phone':
        return this.appointmentPhone.trim() || 'No ingresado';
      default:
        return '';
    }
  }

  private buildAppointmentNotes(phone: string): string | null {
    const parts = [
      this.appointmentKind === 'Llamada' && phone ? `Telefono de contacto: ${phone}` : '',
      this.details.trim() ? `Contexto: ${this.details.trim()}` : '',
      this.appointmentNotes.trim() ? `Notas: ${this.appointmentNotes.trim()}` : '',
    ].filter(Boolean);

    return parts.length ? parts.join('\n') : null;
  }

  public async sendMessage(): Promise<void> {
    const requestId = this.activeRequestId;
    if (!requestId) return;
    if (!this.expertMode && !this.ensureBenefitAccess()) return;

    const user = this.auth.user;
    if (!user) {
      await this.router.navigateByUrl('/login');
      return;
    }

    const body = this.messageDraft.trim();
    if (!body) return;

    this.messageDraft = '';
    await this.broadcastTyping(false);
    this.showQuickReplies = false;
    this.showAttachmentMenu = false;

    if (this.expertMode && this.composerMode === 'internal') {
      await this.insertInternalNote(requestId, body, user.id);
      return;
    }

    const optimisticMessage: CareMessage = {
      id: `tmp-${Date.now()}`,
      body,
      created_at: new Date().toISOString(),
      sender_id: user.id,
      sender_name: 'Tú',
      kind: 'client',
    };

    this.messages = [...this.messages, optimisticMessage];
    this.afterMessagesChanged();

    const { data, error } = await this.supabase.client
      .from('care_messages')
      .insert({
        request_id: requestId,
        sender_id: user.id,
        body,
      })
      .select('id, body, created_at, sender_id')
      .single();

    if (error) {
      this.messages = this.messages.filter((message) => message.id !== optimisticMessage.id);
      this.afterMessagesChanged();
      alert(error.message);
      return;
    }

    this.messages = this.messages.map((message) =>
      message.id === optimisticMessage.id ? { ...(data as CareMessage), sender_name: 'Tú', kind: 'client' } : message
    );
    await this.loadMessages();
  }

  public isOwnMessage(senderId: string): boolean {
    return senderId === this.auth.user?.id;
  }

  public isInternalMessage(message: CareMessage): boolean {
    return message.kind === 'internal';
  }

  public messageAuthorLabel(message: CareMessage): string {
    if (message.kind === 'internal') return 'Nota interna';
    if (this.isOwnMessage(message.sender_id)) return 'Tú';
    if (message.sender_name?.trim()) return message.sender_name;
    if (this.selectedRequest?.employee_name?.trim() && message.sender_id === this.selectedRequest.employee_id) {
      return this.selectedRequest.employee_name;
    }
    return 'Colaborador';
  }

  public statusLabel(status: string): string {
    switch (status) {
      case 'open':
        return 'Abierto';
      case 'assigned':
        return 'Asignado';
      case 'in_progress':
        return 'En progreso';
      case 'resolved':
        return 'Resuelto';
      case 'closed':
        return 'Cerrado';
      default:
        return status;
    }
  }

  public memberRoleLabel(value: string | null | undefined): string {
    switch (value) {
      case 'hr_admin':
        return 'RR.HH.';
      case 'manager':
        return 'Manager';
      case 'employee':
        return 'Empleado';
      case 'company_admin':
        return 'Administrador empresa';
      default:
        return value || 'No informado';
    }
  }

  public setExpertFilter(filter: ExpertFilter): void {
    this.expertActiveFilter = filter;
  }

  public toggleExpertMenu(): void {
    this.showExpertMenu = !this.showExpertMenu;
  }

  public async setAvailability(state: ExpertAvailability): Promise<void> {
    const userId = this.auth.user?.id;
    if (!userId) return;

    this.availability = state;

    const { error } = await this.supabase.client
      .from('expert_presence')
      .upsert({
        expert_id: userId,
        status: state,
      })
      .select('expert_id')
      .maybeSingle();

    if (error) {
      alert(error.message);
    }
  }

  public async updateAppointmentStatus(appointment: AppointmentRow, status: AppointmentStatus): Promise<void> {
    const { error } = await this.supabase.client.from('appointments').update({ status }).eq('id', appointment.id);
    if (error) {
      alert(error.message);
      return;
    }

    appointment.status = status;
    if (this.expertMode) {
      await this.loadSelectedAppointments();
      return;
    }

    await this.loadEmployeeAppointments();
  }

  public expertAvailabilityLabel(): string {
    switch (this.availability) {
      case 'busy':
        return 'Ocupado';
      case 'away':
        return 'Ausente';
      default:
        return 'Online';
    }
  }

  public slaLabel(request: ExpertRequest): string {
    const hours = Math.max(0, Math.floor((Date.now() - new Date(request.updated_at || request.created_at).getTime()) / 3600000));
    if (hours < 1) return 'Ahora';
    if (hours < 24) return `Hace ${hours}h`;
    return `Hace ${Math.floor(hours / 24)}d`;
  }

  public slaClass(request: ExpertRequest): string {
    const hours = Math.max(0, (Date.now() - new Date(request.updated_at || request.created_at).getTime()) / 3600000);
    if (hours >= 24) return 'is-critical';
    if (hours >= 6) return 'is-warning';
    return 'is-good';
  }

  public async toggleTag(tag: string): Promise<void> {
    const request = this.selectedRequest;
    const userId = this.auth.user?.id;
    if (!request || !userId) return;

    const alreadySelected = this.selectedTags.includes(tag);
    const next = alreadySelected
      ? this.selectedTags.filter((item) => item !== tag)
      : [...this.selectedTags, tag];

    this.selectedTags = next;

    if (alreadySelected) {
      const { error } = await this.supabase.client
        .from('care_request_tags')
        .delete()
        .eq('request_id', request.id)
        .eq('tag', tag);
      if (error) alert(error.message);
      return;
    }

    const { error } = await this.supabase.client.from('care_request_tags').insert({
      request_id: request.id,
      tag,
      created_by: userId,
    });
    if (error) alert(error.message);
  }

  public insertQuickReply(body: string): void {
    this.messageDraft = body;
    this.composerMode = 'client';
    this.showQuickReplies = false;
    void this.broadcastTyping(true);
  }

  public insertAttachmentTemplate(body: string): void {
    this.messageDraft = body;
    this.showAttachmentMenu = false;
    void this.broadcastTyping(true);
  }

  public onMessageDraftChange(value: string): void {
    this.messageDraft = value;
    void this.broadcastTyping(value.trim().length > 0);
  }

  public get expertFilteredItems(): ExpertRequest[] {
    const term = this.searchTerm.trim().toLowerCase();
    return this.expertRequests
      .filter((request) => {
        const matchesTerm =
          !term ||
          request.topic.toLowerCase().includes(term) ||
          (request.employee_name ?? '').toLowerCase().includes(term) ||
          (request.employee_email ?? '').toLowerCase().includes(term);

        if (!matchesTerm) return false;

        switch (this.expertActiveFilter) {
          case 'mine':
            return request.assigned_expert_id === this.auth.user?.id;
          case 'open':
            return request.status === 'open';
          case 'unread':
            return request.status === 'open' && request.assigned_expert_id !== this.auth.user?.id;
          default:
            return true;
        }
      })
      .sort((left, right) => {
        return new Date(right.updated_at || right.created_at).getTime() - new Date(left.updated_at || left.created_at).getTime();
      });
  }

  public async selectRequest(request: ExpertRequest): Promise<void> {
    this.selectedRequest = request;
    this.activeRequestId = request.id;
    this.activeRequestChannel = request.channel;
    this.statusDraft = request.status;
    this.channel = request.channel;
    this.topic = request.topic;
    this.composerMode = 'client';
    this.showQuickReplies = false;
    this.showAttachmentMenu = false;
    this.showChat = false;
    this.selectedIntakeId = null;
    await this.loadMessages();
    await this.setupRealtime();
    await this.loadSelectedContext();
    await this.loadSelectedAppointments();
    void this.loadRequestFollowups();
  }

  public async claimSelectedRequest(): Promise<void> {
    const request = this.selectedRequest;
    const userId = this.auth.user?.id;
    if (!request || !userId) return;

    this.loading = true;
    try {
      const { error } = await this.supabase.client
        .from('care_requests')
        .update({ assigned_expert_id: userId, status: request.status === 'open' ? 'assigned' : request.status })
        .eq('id', request.id);
      if (error) throw error;

      await this.supabase.client
        .from('appointments')
        .update({ expert_id: userId })
        .eq('request_id', request.id)
        .is('expert_id', null);

      await this.loadExpertRequests(request.id);
    } catch (err: any) {
      alert(err?.message ?? 'No se pudo tomar el caso.');
    } finally {
      this.loading = false;
    }
  }

  public async saveSelectedStatus(): Promise<void> {
    const request = this.selectedRequest;
    if (!request) return;

    this.loading = true;
    try {
      const { error } = await this.supabase.client
        .from('care_requests')
        .update({ status: this.statusDraft })
        .eq('id', request.id);
      if (error) throw error;

      await this.loadExpertRequests(request.id);
    } catch (err: any) {
      alert(err?.message ?? 'No se pudo actualizar el estado.');
    } finally {
      this.loading = false;
    }
  }

  private canAdvanceFromCurrentStep(): boolean {
    if (this.advisorStep === 1) {
      return true;
    }

    if (this.advisorStep === 2 && this.channel === 'Chat' && !this.details.trim()) {
      alert('Cuéntanos brevemente tu situación antes de continuar.');
      return false;
    }

    if (this.advisorStep === 2 && this.canScheduleAppointment && (!this.appointmentDate || !this.appointmentTime)) {
      alert('Selecciona día y hora para continuar con la reserva.');
      return false;
    }

    if (this.advisorStep === 2 && this.canScheduleAppointment && this.isAppointmentSlotPast(this.appointmentTime)) {
      alert('Ese horario ya paso. Elige una hora futura.');
      this.appointmentTime = '';
      this.appointmentDetailsStep = false;
      return false;
    }

    if (this.advisorStep === 2 && this.canScheduleAppointment && this.isAppointmentSlotBooked(this.appointmentTime)) {
      alert('Ese horario ya fue reservado. Elige otra hora.');
      this.appointmentTime = '';
      this.appointmentDetailsStep = false;
      return false;
    }

    if (this.advisorStep === 2 && this.canScheduleAppointment && !this.appointmentDetailsStep) {
      return true;
    }

    if (this.advisorStep === 2 && this.channel === 'Llamada' && this.appointmentDetailsStep && !this.appointmentPhone.trim()) {
      alert('Ingresa un telefono de contacto para la llamada.');
      return false;
    }

    if (this.advisorStep === 2 && this.channel === 'Llamada' && this.appointmentDetailsStep && !this.details.trim()) {
      alert('Agrega el contexto de la llamada para que el experto llegue preparado.');
      return false;
    }

    return true;
  }

  private async bootstrap(): Promise<void> {
    this.loading = true;
    const { data: sessionData } = await this.supabase.client.auth.getSession();
    const user = sessionData?.session?.user;

    try {
      let role = await this.auth.getCurrentProfileRole();
      if (!role && user) {
        role = (user.user_metadata?.['role'] || 'care_expert') as ProfileRole;
      }
      this.profileRole = role;

      // Solo el profesional 'care_expert' entra al panel operativo para atender a otros.
      // El Administrador y los Colaboradores entran al flujo de usuario para solicitar asesoría personalizada.
      this.expertMode = role === 'care_expert';

      if (this.expertMode) {
        this.hasBenefitAccess = true;
        try {
          await this.loadExpertPresence();
        } catch (e) {
          console.warn('Error al cargar presencia:', e);
        }

        try {
          await this.loadExpertRequests();
        } catch (e) {
          console.warn('Error al cargar solicitudes de experto:', e);
          this.expertRequests = this.getDemoRequests();
        }

        this.setupAppointmentsRealtime();
        this.loading = false;
        return;
      }

      this.hasBenefitAccess = role === 'admin' ? true : await this.loadCurrentUserBenefitAccess(user?.id ?? null);
      if (!this.hasBenefitAccess) {
        alert('Tu empresa necesita una suscripción activa para solicitar Care Experts.');
        await this.router.navigateByUrl('/dashboard');
        return;
      }
    } catch (err) {
      console.error('Error en bootstrap de Care Experts:', err);
      if (user) {
        this.expertMode = true;
        this.hasBenefitAccess = true;
        this.expertRequests = this.getDemoRequests();
        this.setupAppointmentsRealtime();
        this.loading = false;
        return;
      }
      await this.router.navigateByUrl('/home');
      return;
    }

    this.setupAppointmentsRealtime();
    await this.loadEmployeeAppointments();
    await this.loadEmployeeTasks();

    let isInitialRender = true;
    this.route.queryParamMap.subscribe((params) => {
      const requestId = params.get('request');
      if (!requestId || requestId === this.activeRequestId) {
        if (isInitialRender) {
          this.loading = false;
          isInitialRender = false;
        }
        return;
      }
      isInitialRender = false;
      void this.openRequest(requestId);
    });
  }

  private ensureBenefitAccess(): boolean {
    if (this.hasBenefitAccess) return true;
    alert('Tu empresa necesita una suscripcion activa para usar Care Experts.');
    return false;
  }

  private formatCareRequestError(error: unknown): string {
    const message = error && typeof error === 'object' && 'message' in error ? String((error as { message?: unknown }).message ?? '') : '';
    const code = error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code ?? '') : '';

    if (code === '42501' || message.includes('row-level security') || message.includes('care_requests')) {
      return 'No pudimos iniciar el chat porque este usuario todavia no tiene acceso activo a los beneficios de su empresa. Activa el plan piloto o revisa su membresia de empresa.';
    }

    return message || 'No se pudo crear la solicitud. Intentalo nuevamente.';
  }

  private async loadCurrentUserBenefitAccess(userId: string | null): Promise<boolean> {
    if (!userId) return false;

    const { data: membership, error: membershipError } = await this.supabase.client
      .from('company_members')
      .select('company_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (membershipError || !membership?.company_id) return false;

    const { data, error } = await this.supabase.client.rpc('can_company_use_benefits', {
      target_company_id: membership.company_id,
    });

    if (error) return false;
    return data === true;
  }

  private async openRequest(requestId: string): Promise<void> {
    if (!this.expertMode && !this.ensureBenefitAccess()) return;
    this.loading = true;
    try {
      const { data, error } = await this.supabase.client
        .from('care_requests')
        .select('id, channel, topic')
        .eq('id', requestId)
        .maybeSingle();

      if (error) throw error;
      if (!data?.id) throw new Error('No se encontró la solicitud.');

      this.activeRequestId = data.id as string;
      this.activeRequestChannel = (data.channel as SupportChannel) ?? 'Chat';
      this.channel = (data.channel as SupportChannel) ?? 'Chat';
      this.topic = (data.topic as string) ?? this.topic;

      await this.loadMessages();
      await this.setupRealtime();
      await this.loadEmployeeAppointments();
      await this.loadEmployeeTasks();
    } catch (err: any) {
      console.error(err);
      alert(err?.message ?? 'No se pudo abrir el chat.');
    } finally {
      this.loading = false;
    }
  }

  private async loadMessages(): Promise<void> {
    const requestId = this.activeRequestId;
    if (!requestId) return;

    const { data, error } = await this.supabase.client
      .from('care_messages')
      .select('id, body, created_at, sender_id')
      .eq('request_id', requestId)
      .order('created_at', { ascending: true });

    if (error) throw error;

    const messages = (data ?? []) as CareMessage[];
    const senderIds = Array.from(new Set(messages.map((message) => message.sender_id).filter(Boolean)));

    let senderNames = new Map<string, string | null>();
    if (senderIds.length) {
      const { data: profiles, error: profilesError } = await this.supabase.client
        .from('profiles')
        .select('id, full_name, email')
        .in('id', senderIds);

      if (profilesError) throw profilesError;

      senderNames = new Map(
        (profiles ?? []).map((profile: any) => [
          profile.id as string,
          ((profile.full_name as string | null | undefined) ?? (profile.email as string | null | undefined) ?? null),
        ])
      );
    }

    const dbMessages = messages.map((message) => ({
      ...message,
      sender_name: senderNames.get(message.sender_id) ?? null,
      kind: 'client' as const,
    }));

    if (!this.expertMode) {
      this.messages = dbMessages;
      this.afterMessagesChanged();
      return;
    }

    const { data: internalNotes, error: internalNotesError } = await this.supabase.client
      .from('internal_notes')
      .select('id, body, created_at, author_id')
      .eq('request_id', requestId)
      .order('created_at', { ascending: true });

    if (internalNotesError) throw internalNotesError;

    const notes = (internalNotes ?? []).map((note: any) => ({
      id: note.id as string,
      body: note.body as string,
      created_at: note.created_at as string,
      sender_id: note.author_id as string,
      sender_name: 'Nota interna',
      kind: 'internal' as const,
    }));

    this.messages = [...dbMessages, ...notes].sort(
      (left, right) => new Date(left.created_at).getTime() - new Date(right.created_at).getTime()
    );
    this.afterMessagesChanged();
  }

  private async loadEmployeeAppointments(): Promise<void> {
    const userId = this.auth.user?.id;
    if (!userId) return;

    const { data, error } = await this.supabase.client
      .from('appointments')
      .select(
          'id, request_id, employee_id, expert_id, kind, scheduled_for, notes, status, created_at, meeting_provider, meeting_url, meeting_code, meeting_space_name'
      )
      .eq('employee_id', userId)
      .order('scheduled_for', { ascending: true })
      .limit(6);

    if (error) {
      this.employeeAppointments = [];
      return;
    }

    this.employeeAppointments = (data ?? []) as AppointmentRow[];
  }

  private async loadEmployeeTasks(): Promise<void> {
    const userId = this.auth.user?.id;
    if (!userId) {
      this.employeeTasks = [];
      return;
    }

    const { data, error } = await this.supabase.client
      .from('care_tasks')
      .select('id, request_id, employee_id, created_by, title, notes, due_at, priority, status, created_at')
      .eq('employee_id', userId)
      .order('created_at', { ascending: true });

    if (error) {
      this.employeeTasks = [];
      return;
    }

    this.employeeTasks = (data ?? []) as CareTaskRow[];
  }

  private async loadSelectedAppointments(): Promise<void> {
    const request = this.selectedRequest;
    if (!request) {
      this.selectedAppointments = [];
      return;
    }

    const { data, error } = await this.supabase.client
      .from('appointments')
      .select(
        'id, request_id, employee_id, expert_id, kind, scheduled_for, notes, status, created_at, meeting_provider, meeting_url, meeting_code, meeting_space_name'
      )
      .eq('request_id', request.id)
      .order('scheduled_for', { ascending: true })
      .limit(6);

    if (error) {
      this.selectedAppointments = [];
      return;
    }

    this.selectedAppointments = (data ?? []) as AppointmentRow[];
  }

  private getDemoRequests(): ExpertRequest[] {
    const now = new Date().toISOString();
    const currentUserId = this.auth.user?.id ?? null;
    return [
      {
        id: 'demo-req-1',
        topic: 'Orientación Cuidados Adulto Mayor',
        channel: 'Chat',
        status: 'open',
        created_at: now,
        updated_at: now,
        details: 'Familiar con diagnóstico reciente de Alzheimer leve. Requiere información sobre rutinas de cuidado y apoyo al cuidador.',
        employee_id: 'demo-user-1',
        assigned_expert_id: currentUserId,
        employee_name: 'Carolina Méndez (Caso Demo)',
        employee_email: 'carolina.mendez@empresa.cl',
      },
      {
        id: 'demo-req-2',
        topic: 'Evaluación Vivienda y Accesibilidad',
        channel: 'Videollamada',
        status: 'assigned',
        created_at: now,
        updated_at: now,
        details: 'Padre vive en casa de 2 pisos con escaleras. Necesitan asesoría para rampa de acceso y adaptación del baño.',
        employee_id: 'demo-user-2',
        assigned_expert_id: currentUserId,
        employee_name: 'Roberto Morales (Caso Demo)',
        employee_email: 'roberto.morales@empresa.cl',
      },
      {
        id: 'demo-req-3',
        topic: 'Apoyo Temporal al Cuidador',
        channel: 'Llamada',
        status: 'in_progress',
        created_at: now,
        updated_at: now,
        details: 'Solicita servicio de acompañamiento de fin de semana para descanso del cuidador principal.',
        employee_id: 'demo-user-3',
        assigned_expert_id: currentUserId,
        employee_name: 'María José Silva (Caso Demo)',
        employee_email: 'mariajose.silva@empresa.cl',
      },
    ];
  }

  public async createSampleRequest(): Promise<void> {
    this.loading = true;
    try {
      const user = (await this.supabase.client.auth.getSession()).data.session?.user;
      if (!user) {
        alert('No se pudo identificar la sesión actual.');
        return;
      }

      const topics = [
        'Orientación general y trámites de dependencia',
        'Cuidados a domicilio para adulto mayor',
        'Evaluación de accesibilidad en la vivienda',
        'Apoyo emocional para el cuidador principal',
      ];
      const randomTopic = topics[Math.floor(Math.random() * topics.length)];

      const { data, error } = await this.supabase.client
        .from('care_requests')
        .insert({
          employee_id: user.id,
          topic: randomTopic,
          channel: 'Chat',
          status: 'open',
          details: 'Caso de prueba generado desde el panel de Care Expert.',
        })
        .select()
        .single();

      if (error) throw error;
      alert('Caso de prueba creado en la base de datos');
      await this.loadExpertRequests(data?.id);
    } catch (err: any) {
      console.error('Error al crear caso de prueba:', err);
      alert(err.message || 'No se pudo crear el caso en la base de datos');
    } finally {
      this.loading = false;
    }
  }

  private async loadExpertRequests(preferredRequestId?: string): Promise<void> {
    try {
      const { data: requests, error } = await this.supabase.client
        .from('care_requests')
        .select('id, topic, channel, status, created_at, updated_at, details, employee_id, assigned_expert_id')
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;

      if (!requests || requests.length === 0) {
        this.expertRequests = this.getDemoRequests();
      } else {
        const requestIds = requests.map((request: any) => request.id as string).filter(Boolean);
        const employeeIds = Array.from(
          new Set(requests.map((request: any) => request.employee_id as string).filter(Boolean))
        );

        let profilesById = new Map<string, { full_name: string | null; email: string | null }>();
        if (employeeIds.length) {
          const { data: profiles } = await this.supabase.client
            .from('profiles')
            .select('id, full_name, email')
            .in('id', employeeIds);

          profilesById = new Map(
            (profiles ?? []).map((profile: any) => [
              profile.id as string,
              {
                full_name: profile.full_name ?? null,
                email: profile.email ?? null,
              },
            ])
          );
        }

        let overdueAppointmentsByRequestId: Record<string, number> = {};
        let overdueTasksByRequestId: Record<string, number> = {};

        if (requestIds.length) {
          const [appointmentsResult, tasksResult] = await Promise.all([
            this.supabase.client
              .from('appointments')
              .select('request_id, scheduled_for, status')
              .in('request_id', requestIds),
            this.supabase.client
              .from('care_tasks')
              .select('request_id, due_at, status')
              .in('request_id', requestIds),
          ]);

          if (!appointmentsResult.error && appointmentsResult.data) {
            overdueAppointmentsByRequestId = (appointmentsResult.data as Array<{
              request_id: string | null;
              scheduled_for: string;
              status: AppointmentStatus;
            }>).reduce<Record<string, number>>((acc, appointment) => {
              if (!appointment.request_id) return acc;
              const isActive = appointment.status === 'scheduled' || appointment.status === 'confirmed';
              const isOverdue = new Date(appointment.scheduled_for).getTime() < Date.now();
              if (isActive && isOverdue) {
                acc[appointment.request_id] = (acc[appointment.request_id] ?? 0) + 1;
              }
              return acc;
            }, {});
          }

          if (!tasksResult.error && tasksResult.data) {
            overdueTasksByRequestId = (tasksResult.data as Array<{
              request_id: string | null;
              due_at: string | null;
              status: CareTaskStatus;
            }>).reduce<Record<string, number>>((acc, task) => {
              if (!task.request_id || !task.due_at || task.status === 'done') return acc;
              const isOverdue = new Date(task.due_at).getTime() < Date.now();
              if (isOverdue) {
                acc[task.request_id] = (acc[task.request_id] ?? 0) + 1;
              }
              return acc;
            }, {});
          }
        }

        this.overdueAppointmentsByRequestId = overdueAppointmentsByRequestId;
        this.overdueTasksByRequestId = overdueTasksByRequestId;

        this.expertRequests = requests.map((request: any) => {
          const profile = profilesById.get(request.employee_id as string);
          return {
            id: request.id as string,
            topic: request.topic as string,
            channel: request.channel as SupportChannel,
            status: request.status as CareRequestStatus,
            created_at: request.created_at as string,
            updated_at: request.updated_at as string,
            details: (request.details as string | null | undefined) ?? null,
            employee_id: request.employee_id as string,
            assigned_expert_id: (request.assigned_expert_id as string | null | undefined) ?? null,
            employee_name: profile?.full_name?.trim() || profile?.email || 'Colaborador',
            employee_email: profile?.email ?? null,
          };
        });
      }
    } catch (err) {
      console.warn('Usando casos demo por falta de permisos RLS o error en care_requests:', err);
      this.expertRequests = this.getDemoRequests();
    }

    await this.computeExpertMetrics();

    const nextRequest =
      this.expertRequests.find((request) => request.id === preferredRequestId) ??
      this.expertRequests.find((request) => request.id === this.selectedRequest?.id) ??
      this.expertRequests[0] ??
      null;

    this.selectedRequest = nextRequest;
    this.activeRequestId = nextRequest?.id ?? null;
    this.activeRequestChannel = nextRequest?.channel ?? null;
    this.statusDraft = nextRequest?.status ?? 'open';

    if (nextRequest) {
      this.channel = nextRequest.channel;
      this.topic = nextRequest.topic;
      await this.loadMessages();
      await this.setupRealtime();
      await this.loadSelectedContext();
      await this.loadSelectedAppointments();
    } else {
      this.messages = [];
      this.selectedCollaborator = null;
      this.collaboratorIntakes = [];
      this.selectedIntakeId = null;
      this.showContextSheet = false;
      this.showNewIntakeModal = false;
      this.selectedHistory = [];
      this.selectedTags = [];
      this.selectedAppointments = [];
      this.activeRequestChannel = null;
      await this.teardownRealtime();
    }
  }

  private async setupRealtime(): Promise<void> {
    const requestId = this.activeRequestId;
    if (!requestId) return;

    await this.teardownRealtime();

    this.realtimeChannel = this.supabase.client
      .channel(`care_messages:${requestId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'care_messages',
          filter: `request_id=eq.${requestId}`,
        },
        (payload: any) => {
          const row = payload?.new as CareMessage | undefined;
          if (!row?.id) return;
          this.zone.run(() => {
            if (this.messages.some((message) => message.id === row.id)) return;
            this.messages = [
              ...this.messages,
              {
                ...row,
                sender_name:
                  this.selectedRequest?.employee_id === row.sender_id ? this.selectedRequest.employee_name : null,
                kind: 'client',
              },
            ];
            this.afterMessagesChanged();
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'internal_notes',
          filter: `request_id=eq.${requestId}`,
        },
        (payload: any) => {
          const row = payload?.new as { id: string; body: string; created_at: string; author_id: string } | undefined;
          if (!row?.id) return;
          this.zone.run(() => {
            if (this.messages.some((message) => message.id === row.id)) return;
            this.messages = [
              ...this.messages,
              {
                id: row.id,
                body: row.body,
                created_at: row.created_at,
                sender_id: row.author_id,
                sender_name: 'Nota interna',
                kind: 'internal',
              },
            ];
            this.afterMessagesChanged();
          });
        }
      )
      .on(
        'broadcast',
        { event: 'typing' },
        (payload: any) => {
          const userId = this.auth.user?.id;
          const event = payload?.payload as { userId?: string; name?: string | null; isTyping?: boolean } | undefined;
          if (!event?.userId || event.userId === userId) return;

          if (!event.isTyping) {
            this.typingLabel = null;
            if (this.typingTimeout) clearTimeout(this.typingTimeout);
            return;
          }

          this.typingLabel = `${event.name || 'La otra persona'} está escribiendo...`;
          if (this.typingTimeout) clearTimeout(this.typingTimeout);
          this.typingTimeout = setTimeout(() => {
            this.typingLabel = null;
          }, 3500);
        }
      )
      .subscribe();
  }

  private async broadcastTyping(isTyping: boolean): Promise<void> {
    if (!this.realtimeChannel || !this.activeRequestId || this.composerMode === 'internal') return;
    const user = this.auth.user;
    if (!user) return;

    await this.realtimeChannel.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        userId: user.id,
        name: user.user_metadata?.['full_name'] || user.email || 'Usuario',
        isTyping,
      },
    });

    if (this.stopTypingTimeout) clearTimeout(this.stopTypingTimeout);
    if (isTyping) {
      this.stopTypingTimeout = setTimeout(() => {
        void this.broadcastTyping(false);
      }, 1800);
    }
  }

  private afterMessagesChanged(): void {
    this.cdr.detectChanges();
    setTimeout(() => this.scrollMessagesToBottom(), 0);
  }

  private scrollMessagesToBottom(): void {
    const element = this.messagesViewport?.nativeElement;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
  }

  private async teardownRealtime(): Promise<void> {
    if (!this.realtimeChannel) return;
    try {
      await this.supabase.client.removeChannel(this.realtimeChannel);
    } catch {
      // ignore
    } finally {
      this.realtimeChannel = null;
    }
  }

  private setupAppointmentsRealtime(): void {
    if (this.appointmentsRealtimeChannel) return;

    this.appointmentsRealtimeChannel = this.supabase.client
      .channel('public:appointments:realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'appointments',
        },
        () => {
          this.zone.run(async () => {
            // Si el usuario tiene una fecha seleccionada para agendar cita
            if (this.appointmentDate && this.canScheduleAppointment) {
              const previousTime = this.appointmentTime;
              await this.loadBookedAppointmentSlots();

              // Si la hora que tenía elegida fue ocupada por otro usuario en este segundo
              if (previousTime && !this.appointmentTime && this.bookedAppointmentSlots.has(previousTime)) {
                this.appointmentConflictNotice = `El horario de las ${previousTime} acaba de ser reservado por otro usuario. Se actualizó la disponibilidad.`;
                setTimeout(() => {
                  this.appointmentConflictNotice = null;
                  this.cdr.detectChanges();
                }, 7000);
              }
              this.cdr.detectChanges();
            }

            if (this.expertMode) {
              void this.loadSelectedAppointments();
            } else {
              void this.loadEmployeeAppointments();
            }
          });
        }
      )
      .subscribe();
  }

  private async teardownAppointmentsRealtime(): Promise<void> {
    if (!this.appointmentsRealtimeChannel) return;
    try {
      await this.supabase.client.removeChannel(this.appointmentsRealtimeChannel);
    } catch {
      // ignore
    } finally {
      this.appointmentsRealtimeChannel = null;
    }
  }

  private async computeExpertMetrics(): Promise<void> {
    const today = new Date().toDateString();
    this.resolvedToday = this.expertRequests.filter(
      (request) => request.status === 'resolved' && new Date(request.updated_at).toDateString() === today
    ).length;

    const requestIds = this.expertRequests.map((request) => request.id);
    if (!requestIds.length) {
      this.averageResponseMinutes = 0;
      return;
    }

    const { data, error } = await this.supabase.client
      .from('care_messages')
      .select('request_id, sender_id, created_at')
      .in('request_id', requestIds)
      .order('created_at', { ascending: true });

    if (error) {
      this.averageResponseMinutes = 0;
      return;
    }

    const requestMap = new Map(this.expertRequests.map((request) => [request.id, request]));
    const grouped = new Map<string, Array<{ sender_id: string; created_at: string }>>();

    for (const row of data ?? []) {
      const requestId = row.request_id as string;
      const current = grouped.get(requestId) ?? [];
      current.push({
        sender_id: row.sender_id as string,
        created_at: row.created_at as string,
      });
      grouped.set(requestId, current);
    }

    const minutes: number[] = [];
    grouped.forEach((rows, requestId) => {
      const request = requestMap.get(requestId);
      if (!request) return;
      const firstEmployeeMessage = rows.find((row) => row.sender_id === request.employee_id);
      const firstExpertMessage = rows.find((row) => row.sender_id !== request.employee_id);
      if (!firstEmployeeMessage || !firstExpertMessage) return;

      const diff =
        new Date(firstExpertMessage.created_at).getTime() - new Date(firstEmployeeMessage.created_at).getTime();
      if (diff >= 0) minutes.push(Math.round(diff / 60000));
    });

    this.averageResponseMinutes = minutes.length
      ? Math.round(minutes.reduce((sum, value) => sum + value, 0) / minutes.length)
      : 0;
  }

  private async loadSelectedContext(): Promise<void> {
    const request = this.selectedRequest;
    if (!request) return;

    this.selectedHistory = this.expertRequests
      .filter((item) => item.employee_id === request.employee_id && item.id !== request.id)
      .slice(0, 4);

    const { data: tags } = await this.supabase.client
      .from('care_request_tags')
      .select('tag')
      .eq('request_id', request.id)
      .order('created_at', { ascending: true });
    this.selectedTags = (tags ?? []).map((item: any) => item.tag as string);

    const { data: profile } = await this.supabase.client
      .from('profiles')
      .select('full_name, email, company, role')
      .eq('id', request.employee_id)
      .maybeSingle();

    this.cachedProfile = profile;
    this.cachedCompany = (profile?.company as string | undefined) ?? null;
    this.cachedMemberRole = (profile?.role as string | undefined) ?? null;
    this.selectedCollaboratorCompanyId = null;

    try {
      const { data: membership } = await this.supabase.client
        .from('company_members')
        .select('company_id, member_role, companies:companies(name)')
        .eq('user_id', request.employee_id)
        .maybeSingle();

      const companyRow = ((membership as any)?.companies as { name?: string } | undefined) ?? undefined;
      this.cachedCompany = (companyRow?.name as string | undefined) ?? this.cachedCompany;
      this.cachedMemberRole = ((membership as any)?.member_role as string | undefined) ?? this.cachedMemberRole;
      this.selectedCollaboratorCompanyId = ((membership as any)?.company_id as string | undefined) ?? null;
    } catch {
      // ignore
    }

    try {
      const { data: intakes } = await this.supabase.client
        .from('care_intakes')
        .select('*')
        .eq('employee_id', request.employee_id)
        .order('created_at', { ascending: false });

      const list = (intakes || []) as any[];
      this.collaboratorIntakes = list.map((intakeData) => {
        const payload = (intakeData?.payload as any) ?? null;
        const name =
          intakeData?.care_receiver_full_name ||
          this.readPayloadValue(payload, [['care_receiver', 'full_name'], ['care_receiver', 'name']]) ||
          'Familiar';
        const relation =
          this.readPayloadValue(payload, [['caregiver', 'relation'], ['family', 'relation']]) || 'Familiar';
        const condition =
          this.readPayloadValue(payload, [['care_receiver', 'primary_condition'], ['clinical_profile']]) || '';
        const coverage =
          intakeData?.care_receiver_health_coverage ||
          this.readPayloadValue(payload, [['care_receiver', 'health_coverage'], ['health_coverage']]) ||
          '';
        return {
          id: intakeData.id,
          name,
          relation,
          condition,
          coverage,
          createdAt: intakeData.created_at,
          raw: intakeData,
        };
      });

      const selected =
        this.collaboratorIntakes.find((i) => i.id === this.selectedIntakeId) ||
        this.collaboratorIntakes[0] ||
        null;
      if (selected) {
        this.selectedIntakeId = selected.id;
        this.applyIntake(selected.raw);
      } else {
        this.selectedIntakeId = null;
        this.applyIntake(null);
      }
    } catch {
      this.collaboratorIntakes = [];
      this.selectedIntakeId = null;
      this.applyIntake(null);
    }
  }

  public selectIntake(intakeId: string): void {
    this.selectedIntakeId = intakeId;
    const found = this.collaboratorIntakes.find((i) => i.id === intakeId);
    if (found) {
      this.applyIntake(found.raw);
    }
    this.cdr.markForCheck();
  }

  private applyIntake(intakeData: any): void {
    const request = this.selectedRequest;
    if (!request) return;

    let location: string | null = null;
    let familyAge: string | null = null;
    let relation: string | null = null;
    let condition: string | null = null;
    let dependencyLevel: string | null = null;
    let preferredContact: string | null = null;
    let supportNetwork: string | null = null;
    let hasTwoFloors: string | null = null;
    let careReceiverName: string | null = null;
    let careReceiverRut: string | null = null;
    let careReceiverBirthDate: string | null = null;
    let careReceiverPhone: string | null = null;
    let healthCoverage: string | null = null;
    let budgetMonthlyMax: number | string | null = null;
    let funding: string | null = null;
    let careType: string | null = null;
    let urgency: string | null = null;
    let notes: string | null = null;

    if (intakeData) {
      const payload = (intakeData?.payload as any) ?? null;
      const comunaVal =
        (intakeData as any)?.care_receiver_comuna ||
        this.readPayloadValue(payload, [['location', 'comuna'], ['comuna']]);
      const cityVal =
        (intakeData as any)?.care_receiver_city ||
        this.readPayloadValue(payload, [['location', 'city'], ['city']]);
      if (comunaVal && cityVal && comunaVal.toLowerCase() !== cityVal.toLowerCase()) {
        location = `${comunaVal}, ${cityVal}`;
      } else {
        location =
          comunaVal ||
          cityVal ||
          (intakeData as any)?.care_receiver_address ||
          this.readPayloadValue(payload, [
            ['location', 'address'],
            ['location', 'region'],
            ['location', 'postal_code'],
          ]);
      }
      familyAge = this.readPayloadValue(payload, [
        ['care_receiver', 'age'],
        ['family', 'age'],
        ['relative', 'age'],
        ['dependent', 'age'],
      ]);
      relation = this.readPayloadValue(payload, [['caregiver', 'relation'], ['family', 'relation']]);
      condition = this.readPayloadValue(payload, [['care_receiver', 'primary_condition'], ['clinical_profile']]);
      dependencyLevel = this.readPayloadValue(payload, [['care_receiver', 'dependency_level']]);
      preferredContact = this.readPayloadValue(payload, [['preferences', 'preferred_contact']]);
      supportNetwork = this.readPayloadValue(payload, [['family_context', 'support_network']]);
      hasTwoFloors = this.readPayloadValue(payload, [['location', 'has_two_floors'], ['location', 'two_floors']]);

      careReceiverName =
        intakeData?.care_receiver_full_name ||
        this.readPayloadValue(payload, [['care_receiver', 'full_name'], ['care_receiver', 'name']]);
      careReceiverRut =
        intakeData?.care_receiver_rut || this.readPayloadValue(payload, [['care_receiver', 'rut']]);
      careReceiverBirthDate =
        intakeData?.care_receiver_birth_date || this.readPayloadValue(payload, [['care_receiver', 'birth_date']]);
      careReceiverPhone =
        intakeData?.care_receiver_phone || this.readPayloadValue(payload, [['care_receiver', 'phone']]);
      healthCoverage =
        intakeData?.care_receiver_health_coverage ||
        this.readPayloadValue(payload, [['care_receiver', 'health_coverage'], ['health_coverage'], ['prevision']]);

      budgetMonthlyMax = this.readPayloadValue(payload, [['budget', 'monthly_max'], ['budget', 'max'], ['budget']]);
      funding = this.readPayloadValue(payload, [['budget', 'funding'], ['funding']]);
      careType = this.readPayloadValue(payload, [['care_type'], ['type']]);
      urgency = this.readPayloadValue(payload, [['urgency'], ['priority']]);
      notes = this.readPayloadValue(payload, [['notes'], ['observations'], ['comments']]);
    }

    this.selectedCollaborator = {
      fullName: request.employee_name ?? (this.cachedProfile?.full_name as string | undefined) ?? null,
      email: request.employee_email ?? (this.cachedProfile?.email as string | undefined) ?? null,
      company: this.cachedCompany,
      memberRole: this.cachedMemberRole,
      location,
      familyAge,
      relation,
      condition,
      dependencyLevel,
      preferredContact,
      supportNetwork,
      hasTwoFloors,
      careReceiverName,
      careReceiverRut,
      careReceiverBirthDate,
      careReceiverPhone,
      healthCoverage,
      budgetMonthlyMax,
      funding,
      careType,
      urgency,
      notes,
    };
  }

  private readPayloadValue(payload: any, candidates: string[][]): string | null {
    if (!payload || typeof payload !== 'object') return null;
    for (const path of candidates) {
      let current = payload;
      for (const segment of path) current = current?.[segment];
      if (current !== null && current !== undefined && `${current}`.trim()) {
        return `${current}`;
      }
    }
    return null;
  }

  private async loadExpertPresence(): Promise<void> {
    const userId = this.auth.user?.id;
    if (!userId) return;

    const { data, error } = await this.supabase.client
      .from('expert_presence')
      .select('status')
      .eq('expert_id', userId)
      .maybeSingle();

    if (error) return;
    this.availability = ((data?.status as ExpertAvailability | undefined) ?? 'online');
  }

  private async insertInternalNote(requestId: string, body: string, authorId: string): Promise<void> {
    const optimisticNote: CareMessage = {
      id: `note-${Date.now()}`,
      body,
      created_at: new Date().toISOString(),
      sender_id: authorId,
      sender_name: 'Nota interna',
      kind: 'internal',
    };

    this.messages = [...this.messages, optimisticNote].sort(
      (left, right) => new Date(left.created_at).getTime() - new Date(right.created_at).getTime()
    );

    const { data, error } = await this.supabase.client
      .from('internal_notes')
      .insert({
        request_id: requestId,
        author_id: authorId,
        body,
      })
      .select('id, body, created_at, author_id')
      .single();

    if (error) {
      this.messages = this.messages.filter((message) => message.id !== optimisticNote.id);
      alert(error.message);
      return;
    }

    this.messages = this.messages.map((message) =>
      message.id === optimisticNote.id
        ? {
            id: data.id as string,
            body: data.body as string,
            created_at: data.created_at as string,
            sender_id: data.author_id as string,
            sender_name: 'Nota interna',
            kind: 'internal',
          }
        : message
    );
  }

  private async createDailyRoomForAppointment(appointmentId: string): Promise<{ error: string | null }> {
    const { error } = await this.getDailyMeetingAccess(appointmentId);
    return { error };
  }

  private async getDailyMeetingAccess(appointmentId: string): Promise<{ data: any; error: string | null }> {
    const session = await this.supabase.client.auth.getSession();
    const accessToken = session.data.session?.access_token;

    if (!accessToken) {
      return { data: null, error: 'Tu sesión expiró. Vuelve a iniciar sesión e inténtalo otra vez.' };
    }

    const { data, error } = await this.supabase.client.functions.invoke(
      'create-daily-room',
      {
        body: { appointmentId },
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (error) {
      const context = (error as any).context;

      if (context instanceof Response) {
        try {
          const payload = await context.json();
          if (payload?.error) {
            const detail = payload?.detail ? ` ${String(payload.detail)}` : '';
            const code = payload?.code ? ` (${String(payload.code)})` : '';
            return { data: null, error: `${String(payload.error)}${code}${detail}` };
          }
        } catch {
          try {
            const text = await context.text();
            if (text.trim()) {
              return { data: null, error: text };
            }
          } catch {
            // ignore secondary parsing errors
          }
        }
      }

      if (error.message === 'Failed to send a request to the Edge Function') {
        return {
          data: null,
          error:
            'No se pudo conectar con la Edge Function. Verifica que `create-daily-room` esté desplegada y que la configuración CORS/JWT actualizada ya esté publicada en Supabase.',
        };
      }

      return { data: null, error: error.message };
    }

    if ((data as any)?.error) {
      return { data: null, error: String((data as any).error) };
    }

    return { data, error: null };
  }

  // ── Followup Tracking ──────────────────────────────────────

  public getStatusColor(status: PatientStatus): string {
    return PATIENT_STATUS_CONFIG[status]?.color ?? '#6B7B85';
  }

  public getStatusIcon(status: PatientStatus): string {
    return PATIENT_STATUS_CONFIG[status]?.icon ?? 'help';
  }

  public getStatusLabel(status: PatientStatus): string {
    return PATIENT_STATUS_CONFIG[status]?.label ?? status;
  }

  public getFollowupTypeIcon(type: FollowupType): string {
    return FOLLOWUP_TYPE_CONFIG[type]?.icon ?? 'note';
  }

  public getFollowupTypeLabel(type: FollowupType): string {
    return FOLLOWUP_TYPE_CONFIG[type]?.label ?? type;
  }

  public housingTypeLabel(value: string | null | undefined): string {
    const map: Record<string, string> = {
      house_1f:      'Casa de 1 piso (Sin escaleras)',
      house_2f:      'Casa de 2 o más pisos (Con escaleras)',
      dept_elevator: 'Departamento con ascensor',
      dept_stairs:   'Departamento sin ascensor (Escaleras)',
      adapted:       'Vivienda adaptada (Con rampa / Salvaescaleras)',
      yes:           'Casa de 2 o más pisos (Con escaleras)',
      no:            'Casa de 1 piso / Depto con ascensor',
    };
    return map[value ?? ''] ?? value ?? 'No informado';
  }

  public careTypeLabel(value: string | null | undefined): string {
    const map: Record<string, string> = {
      guidance:    'Orientación general',
      home_care:   'Cuidados a domicilio',
      residential: 'Residencia',
      nursing:     'Enfermería',
      dementia:    'Demencia / Alzheimer',
      respite:     'Apoyo temporal al cuidador',
    };
    return map[value ?? ''] ?? value ?? 'No informado';
  }

  public dependencyLevelLabel(value: string | null | undefined): string {
    const map: Record<string, string> = {
      low:    'Baja',
      medium: 'Media / Moderada',
      high:   'Alta',
      full:   'Dependencia total',
    };
    return map[value ?? ''] ?? value ?? 'No informado';
  }

  public urgencyLabel(value: string | null | undefined): string {
    const map: Record<string, string> = {
      immediate:    'Inmediata',
      '3m':         'En 3 meses',
      '6m':         'En 6 meses',
      exploring:    'Explorando opciones',
      month:        'En este mes',
      three_months: 'En 3 meses',
      planning:     'Planificando a futuro',
    };
    return map[value ?? ''] ?? value ?? 'No informada';
  }

  public fundingLabel(value: string | null | undefined): string {
    const map: Record<string, string> = {
      self_funder:     'Pago privado / Propio',
      local_authority: 'Ayuda pública / Subvención',
      family:          'Apoyo familiar',
      insurance:       'Seguro complementario',
    };
    return map[value ?? ''] ?? value ?? 'No informado';
  }

  public preferredContactLabel(value: string | null | undefined): string {
    const map: Record<string, string> = {
      chat:  'Chat',
      phone: 'Llamada telefónica',
      video: 'Videollamada',
    };
    return map[value ?? ''] ?? value ?? 'No informado';
  }

  public relationLabel(val: string | null | undefined, collaboratorName?: string | null): string {
    if (!val) return 'Familiar';
    const v = val.trim().toLowerCase();
    const colName = collaboratorName?.trim() || 'el colaborador';
    if (v === 'padre' || v === 'padres' || v === 'father') return `Padre / Madre (${colName} es su hijo/a)`;
    if (v === 'madre' || v === 'mother') return `Madre (${colName} es su hijo/a)`;
    if (v === 'hijo' || v === 'hija' || v === 'son' || v === 'daughter') return `Hijo/a (a cargo de ${colName})`;
    if (v === 'abuelo' || v === 'abuela' || v === 'grandparent') return `Abuelo/a (${colName} es su nieto/a)`;
    if (v === 'pareja' || v === 'conyuge' || v === 'esposo' || v === 'esposa' || v === 'spouse') return `Pareja / Cónyuge de ${colName}`;
    if (v === 'tio' || v === 'tia' || v === 'uncle' || v === 'aunt') return `Tío/a (${colName} es su sobrino/a)`;
    if (v === 'hermano' || v === 'hermana' || v === 'sibling') return `Hermano/a de ${colName}`;
    if (v === 'yo' || v === 'mismo' || v === 'self') return `El propio colaborador (${colName})`;
    return val;
  }

  public getDependencyBadgeClass(level: string | null | undefined): string {
    const l = (level || '').toLowerCase();
    if (l === 'high' || l === 'full' || l.includes('sever') || l.includes('total') || l.includes('alta')) return 'ce-chip--danger';
    if (l === 'medium' || l.includes('moder') || l.includes('media')) return 'ce-chip--warning';
    return 'ce-chip--success';
  }

  public formatBudgetValue(value: number | string | null | undefined): string {
    if (value === null || value === undefined || value === '') return 'No informado';
    const num = Number(value);
    if (!isNaN(num) && num > 0) {
      return `$${num.toLocaleString('es-CL')} CLP / mes`;
    }
    return `${value}`;
  }

  public async loadRequestFollowups(): Promise<void> {
    if (!this.selectedRequest) return;
    this.loadingFollowups = true;
    try {
      this.requestFollowups = await this.followupService.getFollowupsByRequest(this.selectedRequest.id);
      this.latestFollowup = this.requestFollowups.length > 0 ? this.requestFollowups[0] : null;
    } catch (err) {
      console.error('Error loading followups:', err);
    } finally {
      this.loadingFollowups = false;
      this.cdr.markForCheck();
    }
  }

  public toggleCustomStatus(): void {
    this.isCustomStatus = !this.isCustomStatus;
    if (this.isCustomStatus && !this.customStatusText) {
      this.customStatusText = '';
    }
  }

  public onStatusSelectChange(value: string): void {
    if (value === '__custom__') {
      this.isCustomStatus = true;
      this.customStatusText = '';
    }
  }

  public async saveFollowup(): Promise<void> {
    if (!this.selectedRequest || !this.auth.user?.id || !this.followupDraft.note.trim()) return;
    this.savingFollowup = true;
    try {
      // Si el Care Expert escribió un estado personalizado libre, lo anteponemos como nota de estado visible
      let effectiveNote = this.followupDraft.note.trim();
      let effectiveStatus = this.followupDraft.patient_status as PatientStatus;

      if (this.isCustomStatus && this.customStatusText.trim()) {
        const customHeader = `[Estado: ${this.customStatusText.trim()}]\n`;
        if (!effectiveNote.startsWith('[Estado:')) {
          effectiveNote = `${customHeader}${effectiveNote}`;
        }
        effectiveStatus = 'requiere_atencion';
      }

      const savedFollowup = await this.followupService.addFollowup({
        request_id: this.selectedRequest.id,
        expert_id: this.auth.user.id,
        employee_id: this.selectedRequest.employee_id,
        patient_status: effectiveStatus,
        note: effectiveNote,
        internal_note: this.followupDraft.internal_note?.trim() || null,
        followup_type: this.followupDraft.followup_type as FollowupType,
        next_followup_date: this.followupDraft.next_followup_date
          ? (this.followupDraft.next_followup_date.includes('T')
              ? this.followupDraft.next_followup_date
              : `${this.followupDraft.next_followup_date}T10:00:00`)
          : null,
        priority: this.followupDraft.priority as FollowupPriority,
      });

      // Si la casilla de notificar por correo está activa, enviamos alerta automática a n8n -> Gmail
      if (this.notifyByEmail) {
        const targetEmail = this.selectedCollaborator?.email || this.selectedRequest.employee_email || '';
        const targetName = this.selectedCollaborator?.fullName || this.selectedRequest.employee_name || 'Colaborador';
        const patientName = this.selectedCollaborator?.careReceiverName || (this.selectedCollaborator?.relation ? `Familiar (${this.selectedCollaborator.relation})` : 'Paciente');
        const nextDate = this.followupDraft.next_followup_date || null;
        const priorityStr = this.followupDraft.priority || 'media';

        const emailResult = await this.dispatchFollowupAlertEmail({
          targetEmail,
          targetName,
          patientName,
          status: effectiveStatus,
          note: effectiveNote,
          priority: priorityStr,
          nextFollowup: nextDate
        });

        if (emailResult.sent) {
          alert(`Seguimiento guardado y notificación por correo enviada con éxito a ${targetEmail}.`);
        } else if (emailResult.message) {
          alert(`Seguimiento guardado con éxito.\n(Aviso de correo: ${emailResult.message})`);
        } else {
          alert('Seguimiento guardado con éxito.');
        }
      } else {
        alert('Seguimiento guardado con éxito.');
      }

      this.followupDraft = this.createDefaultFollowupDraft();
      this.isCustomStatus = false;
      this.customStatusText = '';
      this.showFollowupForm = false;
      await this.loadRequestFollowups();
    } catch (err: any) {
      alert('Error al guardar seguimiento: ' + (err?.message ?? String(err)));
    } finally {
      this.savingFollowup = false;
      this.cdr.markForCheck();
    }
  }

  private async dispatchFollowupAlertEmail(params: {
    targetEmail: string;
    targetName: string;
    patientName: string;
    status: PatientStatus;
    note: string;
    priority: string;
    nextFollowup: string | null;
  }): Promise<{ sent: boolean; message?: string }> {
    if (!params.targetEmail) {
      return { sent: false, message: 'El colaborador no tiene correo electrónico registrado.' };
    }
    if (!this.whatsappBot.getWebhookUrl()) {
      return { 
        sent: false, 
        message: 'No hay URL de Webhook de n8n configurada en tu Perfil (Notificaciones).' 
      };
    }

    const statusInfo = PATIENT_STATUS_CONFIG[params.status] || { label: params.status, color: '#0284c7' };
    const expertName = this.auth.user?.user_metadata?.['full_name'] || this.auth.user?.email || 'Care Expert';

    const html = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 620px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.06);">
        <div style="background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); padding: 24px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 22px; font-weight: 700;">Company Care</h1>
          <p style="margin: 6px 0 0 0; font-size: 13px; opacity: 0.95;">Monitoreo de Bienestar & Acompañamiento Clínico</p>
        </div>

        <div style="padding: 28px 24px;">
          <p style="font-size: 16px; margin: 0 0 14px 0; color: #1e293b;">
            Estimado/a <strong>${params.targetName}</strong>,
          </p>
          <p style="font-size: 14px; line-height: 1.5; color: #475569; margin: 0 0 20px 0;">
            El especialista <strong>${expertName}</strong> ha registrado una nueva actualización y seguimiento clínico para <strong>${params.patientName}</strong> en el sistema de bienestar de Company Care.
          </p>

          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; margin-bottom: 20px;">
            <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
              <tr>
                <td style="padding: 6px 0; color: #64748b; width: 140px;"><strong>Paciente / Familiar:</strong></td>
                <td style="padding: 6px 0; color: #0f172a; font-weight: 600;">${params.patientName}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Estado de salud:</strong></td>
                <td style="padding: 6px 0;">
                  <span style="background-color: ${statusInfo.color}18; color: ${statusInfo.color}; border: 1px solid ${statusInfo.color}40; padding: 4px 10px; border-radius: 20px; font-weight: 600; font-size: 13px; display: inline-block;">
                    ● ${statusInfo.label}
                  </span>
                </td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Prioridad:</strong></td>
                <td style="padding: 6px 0; color: #0f172a; text-transform: capitalize;">${params.priority}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Especialista:</strong></td>
                <td style="padding: 6px 0; color: #0f172a;">${expertName}</td>
              </tr>
              ${params.nextFollowup ? `
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Próximo control:</strong></td>
                <td style="padding: 6px 0; color: #0284c7; font-weight: 600;">${params.nextFollowup}</td>
              </tr>` : ''}
            </table>
          </div>

          <div style="margin-bottom: 24px;">
            <div style="font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; margin-bottom: 8px;">
              Reporte y Evolución Clínica
            </div>
            <div style="background-color: #f0fdf4; border-left: 4px solid #16a34a; padding: 16px; border-radius: 6px; font-size: 14px; line-height: 1.6; color: #1e293b;">
              ${params.note.replace(/\n/g, '<br/>')}
            </div>
          </div>

          <div style="text-align: center; margin: 30px 0 10px 0;">
            <a href="https://companycare.cl/#/requests" style="background-color: #0284c7; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block; box-shadow: 0 2px 4px rgba(2,132,199,0.3);">
              Ver Mi Caso en Company Care →
            </a>
          </div>
        </div>

        <div style="background-color: #f1f5f9; padding: 16px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
          Company Care · SeniorAdvisor Chile. Sistema confidencial de acompañamiento y cuidados.
        </div>
      </div>
    `;

    try {
      const res = await this.whatsappBot.sendNotification({
        email: params.targetEmail,
        recipientName: params.targetName,
        subject: `🩺 Actualización de Monitoreo: ${params.patientName} (${statusInfo.label})`,
        message: `Hola ${params.targetName},\n\nEl especialista ${expertName} ha registrado una nueva actualización de salud para ${params.patientName}: ${statusInfo.label}.\n\nReporte: "${params.note}"`,
        html: html,
        event: 'clinical_followup_created',
        metadata: {
          patient_name: params.patientName,
          status: params.status,
          priority: params.priority
        }
      });
      return { sent: res.success, message: res.message };
    } catch (e: any) {
      console.warn('Error al despachar notificación de seguimiento por correo:', e);
      return { sent: false, message: e?.message || 'Error inesperado al conectar con webhook' };
    }
  }

  public setFollowupPreset(days: number): void {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    this.followupDraft.next_followup_date = `${yyyy}-${mm}-${dd}`;
  }

  public clearFollowupDate(): void {
    this.followupDraft.next_followup_date = '';
  }

  public selectedTemplateCategory: FollowupTemplateCategory = 'todas';
  public activeTemplateId: string | null = null;
  public readonly followupTemplates = CLINICAL_FOLLOWUP_TEMPLATES;

  public readonly templateCategories: { id: FollowupTemplateCategory; label: string; icon: string }[] = [
    { id: 'todas', label: 'Todas', icon: 'apps' },
    { id: 'alimentacion', label: 'Alimentación', icon: 'restaurant' },
    { id: 'medicacion', label: 'Medicación & Salud', icon: 'medication' },
    { id: 'animo', label: 'Ánimo & Sueño', icon: 'sentiment_satisfied' },
    { id: 'movilidad', label: 'Movilidad', icon: 'directions_walk' },
    { id: 'rutina', label: 'Rutina', icon: 'favorite' },
  ];

  public get filteredFollowupTemplates(): FollowupTemplate[] {
    if (this.selectedTemplateCategory === 'todas') {
      return this.followupTemplates;
    }
    return this.followupTemplates.filter(t => t.category === this.selectedTemplateCategory);
  }

  public setTemplateCategory(cat: FollowupTemplateCategory): void {
    this.selectedTemplateCategory = cat;
  }

  public applyClinicalTemplate(template: FollowupTemplate): void {
    this.activeTemplateId = template.id;
    const name = this.getReceiverDisplayName();
    this.followupDraft.patient_status = template.patient_status;
    if (template.followup_type) {
      this.followupDraft.followup_type = template.followup_type;
    }
    this.followupDraft.note = template.getNote(name);
    this.followupDraft.internal_note = template.getInternalNote(name);
  }

  public getReceiverDisplayName(): string {
    const raw = this.selectedCollaborator?.careReceiverName?.trim();
    if (raw) return raw;
    return this.selectedCollaborator?.familyAge ? 'tu familiar' : 'tu ser querido';
  }

  public applyWarmNoteTemplate(type: 'estable' | 'mejorando' | 'seguimiento'): void {
    const receiver = this.getReceiverDisplayName();
    if (type === 'estable') {
      this.followupDraft.patient_status = 'estable';
      this.followupDraft.note = `Conversamos hoy y ${receiver} se encuentra muy estable, tranquilo/a y con buen ánimo. Mantenemos su plan de cuidado sin contratiempos.`;
      this.followupDraft.internal_note = `Rutina cumplida sin novedades. ${receiver} estable y comunicativo/a.`;
    } else if (type === 'mejorando') {
      this.followupDraft.patient_status = 'mejorando';
      this.followupDraft.note = `Revisamos la evolución de ${receiver} y muestra una excelente mejoría y disposición positiva. Seguimos acompañándote paso a paso.`;
      this.followupDraft.internal_note = `Evolución positiva, buena respuesta a las actividades y cuidados programados.`;
    } else if (type === 'seguimiento') {
      this.followupDraft.followup_type = 'llamada';
      this.followupDraft.note = `Realizamos la consulta de seguimiento periódico para revisar las necesidades de ${receiver}. Todo se mantiene en orden y bajo control.`;
      this.followupDraft.internal_note = `Contacto de seguimiento con colaborador. Se aclaran dudas y se valida estado general.`;
    }
  }

  public openNewIntakeModal(): void {
    this.newIntakeDraft = this.createDefaultIntakeDraft();
    if (this.selectedRequest?.employee_name) {
      this.newIntakeDraft.caregiverName = this.selectedRequest.employee_name;
    }
    this.showNewIntakeModal = true;
  }

  public closeNewIntakeModal(): void {
    if (this.savingIntake) return;
    this.showNewIntakeModal = false;
  }

  public async saveNewIntake(): Promise<void> {
    if (!this.selectedRequest) return;
    const name = this.newIntakeDraft.careReceiverFullName.trim();
    if (!name) {
      alert('Por favor, ingresa el nombre de la persona cuidada.');
      return;
    }

    this.savingIntake = true;
    try {
      const payload = {
        care_type: this.newIntakeDraft.careType,
        care_receiver: {
          full_name: name,
          rut: this.newIntakeDraft.careReceiverRut.trim() || null,
          birth_date: this.newIntakeDraft.careReceiverBirthDate || null,
          age: this.newIntakeDraft.careReceiverAge,
          phone: this.newIntakeDraft.careReceiverPhone.trim() || null,
          health_coverage: this.newIntakeDraft.careReceiverHealthCoverage || null,
          primary_condition: this.newIntakeDraft.primaryCondition.trim() || null,
          dependency_level: this.newIntakeDraft.dependencyLevel,
        },
        location: {
          city: this.newIntakeDraft.city.trim() || null,
          postal_code: this.newIntakeDraft.postalCode.trim() || null,
          has_two_floors: this.newIntakeDraft.hasTwoFloors || 'house_1f',
        },
        family_context: {
          support_network: this.newIntakeDraft.supportNetwork.trim() || null,
        },
        budget: {
          monthly_max: this.newIntakeDraft.budgetMonthlyMax,
          funding: this.newIntakeDraft.funding,
        },
        preferences: {
          preferred_contact: this.newIntakeDraft.preferredContact,
        },
        urgency: this.newIntakeDraft.urgency,
        caregiver: {
          name: this.newIntakeDraft.caregiverName.trim() || null,
          relation: this.newIntakeDraft.caregiverRelation.trim() || null,
          company: this.cachedCompany || null,
        },
        notes: this.newIntakeDraft.notes.trim() || null,
      };

      const receiverColumns = {
        care_receiver_full_name: name,
        care_receiver_rut: this.newIntakeDraft.careReceiverRut.trim() || null,
        care_receiver_birth_date: this.newIntakeDraft.careReceiverBirthDate || null,
        care_receiver_phone: this.newIntakeDraft.careReceiverPhone.trim() || null,
        care_receiver_health_coverage: this.newIntakeDraft.careReceiverHealthCoverage || null,
      };

      const insertData = {
        company_id: this.selectedCollaboratorCompanyId,
        employee_id: this.selectedRequest.employee_id,
        created_by: this.auth.user?.id || this.selectedRequest.employee_id,
        payload,
        ...receiverColumns,
      };

      const { data: inserted, error } = await this.supabase.client
        .from('care_intakes')
        .insert(insertData as any)
        .select()
        .single();

      if (error) throw error;

      await this.loadSelectedContext();
      if (inserted?.id) {
        this.selectIntake(inserted.id);
      }

      this.showNewIntakeModal = false;
      alert(`Ficha registrada con éxito para ${name}.`);
    } catch (err: any) {
      alert('Error al guardar la nueva ficha: ' + (err?.message ?? String(err)));
    } finally {
      this.savingIntake = false;
      this.cdr.markForCheck();
    }
  }

  private createDefaultIntakeDraft(): NewIntakeDraft {
    return {
      careReceiverFullName: '',
      careReceiverRut: '',
      careReceiverBirthDate: '',
      careReceiverAge: null,
      careReceiverPhone: '',
      careReceiverHealthCoverage: 'FONASA',
      primaryCondition: '',
      dependencyLevel: 'medium',
      careType: 'home_care',
      city: '',
      postalCode: '',
      hasTwoFloors: 'house_1f',
      supportNetwork: '',
      budgetMonthlyMax: 500000,
      funding: 'self_funder',
      preferredContact: 'phone',
      urgency: 'immediate',
      caregiverName: '',
      caregiverRelation: 'Hijo/a',
      notes: '',
    };
  }

  private createDefaultFollowupDraft(): { patient_status: string; followup_type: string; note: string; internal_note: string; next_followup_date: string; priority: string } {
    return {
      patient_status: 'estable',
      followup_type: 'nota_interna',
      note: '',
      internal_note: '',
      next_followup_date: '',
      priority: 'media',
    };
  }
}
