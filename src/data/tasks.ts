// Tareas de conversación con objetivo concreto (no charla libre).
// La IA interpreta un papel y comprueba si el usuario cumple los objetivos.

export interface ChatTask {
  id: string;
  level: 'A1' | 'A2' | 'B1' | 'B2';
  title: string;
  emoji: string;
  scenario: string; // descripción en español para el usuario
  aiRole: string; // instrucciones de papel para la IA (inglés)
  goals: string[]; // objetivos visibles (español)
  opening: string; // primera frase de la IA
  usefulPhrases: [string, string][];
}

export const TASKS: ChatTask[] = [
  {
    id: 'cafe-order',
    level: 'A1',
    title: 'Pedir en una cafetería',
    emoji: '☕',
    scenario: 'Estás en una cafetería de Londres. Pide algo de beber y de comer, pregunta el precio y paga.',
    aiRole: 'You are a friendly barista in a London café. The menu: coffee £2.50, tea £2, orange juice £3, croissant £2, chocolate cake £3.50, sandwich £4.50. Ask what they want, size, eat in or take away, and how they want to pay.',
    goals: ['Pedir una bebida', 'Pedir algo de comer', 'Preguntar cuánto cuesta', 'Decir cómo vas a pagar'],
    opening: "Hi there! What can I get you today?",
    usefulPhrases: [
      ["Can I have a coffee, please?", '¿Me pone un café, por favor?'],
      ['How much is it?', '¿Cuánto es?'],
      ['Can I pay by card?', '¿Puedo pagar con tarjeta?'],
      ['To take away, please.', 'Para llevar, por favor.'],
    ],
  },
  {
    id: 'introduce-yourself',
    level: 'A1',
    title: 'Preséntate a un compañero',
    emoji: '👋',
    scenario: 'Es tu primer día en un curso de inglés. Un compañero te saluda. Preséntate y hazle preguntas.',
    aiRole: 'You are Sam, a friendly classmate on the first day of an English course in Dublin. You are 29, from Canada, and you work as a nurse. Answer questions briefly and ask the user simple questions too.',
    goals: ['Decir tu nombre y de dónde eres', 'Decir a qué te dedicas', 'Hacer al menos dos preguntas a Sam', 'Despedirte'],
    opening: "Hello! I'm Sam. Is this your first day too?",
    usefulPhrases: [
      ["I'm from Spain.", 'Soy de España.'],
      ['I work as a...', 'Trabajo de...'],
      ['What do you do?', '¿A qué te dedicas?'],
      ['Nice to meet you.', 'Encantado de conocerte.'],
    ],
  },
  {
    id: 'directions',
    level: 'A1',
    title: 'Preguntar una dirección',
    emoji: '🗺️',
    scenario: 'Estás perdido en Edimburgo. Pregunta a alguien cómo llegar a la estación de tren y confirma las indicaciones.',
    aiRole: 'You are a local person in Edinburgh. The train station is 10 minutes on foot: go straight on, turn left at the church, then the station is on the right, next to a big hotel. Give directions clearly and check the user understood.',
    goals: ['Saludar y pedir ayuda educadamente', 'Preguntar cómo llegar a la estación', 'Preguntar si está lejos', 'Repetir las indicaciones para confirmarlas'],
    opening: "Hello! You look a bit lost. Can I help you?",
    usefulPhrases: [
      ['Excuse me, how do I get to...?', 'Perdone, ¿cómo llego a...?'],
      ['Is it far from here?', '¿Está lejos de aquí?'],
      ['So I go straight on and...', 'Entonces sigo recto y...'],
    ],
  },
  {
    id: 'hotel-checkin',
    level: 'A2',
    title: 'Registrarte en un hotel',
    emoji: '🏨',
    scenario: 'Llegas a tu hotel en Nueva York. Haz el check-in, pregunta por el desayuno y el wifi, y resuelve un problema: pediste una habitación con dos camas.',
    aiRole: 'You are a receptionist at a hotel in New York. The booking under the user\'s name shows a double room for 3 nights (a mistake: the user asked for twin beds). Breakfast is 7-10 am on the first floor; wifi password is "Liberty2026". Be polite and solve the problem if the user explains it.',
    goals: ['Decir que tienes una reserva y a qué nombre', 'Preguntar por el horario del desayuno', 'Pedir la contraseña del wifi', 'Explicar el problema de las camas y conseguir solucionarlo'],
    opening: "Good evening, welcome to the Hudson Hotel. How can I help you?",
    usefulPhrases: [
      ['I have a booking under the name...', 'Tengo una reserva a nombre de...'],
      ['What time is breakfast?', '¿A qué hora es el desayuno?'],
      ['I asked for two single beds.', 'Pedí dos camas individuales.'],
    ],
  },
  {
    id: 'doctor',
    level: 'A2',
    title: 'Explicar síntomas al médico',
    emoji: '🩺',
    scenario: 'Estás de viaje en Reino Unido y no te encuentras bien. Explica al médico qué te pasa, desde cuándo, y pregunta qué tienes que hacer.',
    aiRole: 'You are a GP (family doctor) in the UK. Ask about symptoms, how long, temperature, allergies to medicine. Conclude it is probably a throat infection or a cold depending on what the user says; give simple advice.',
    goals: ['Describir al menos dos síntomas', 'Decir desde cuándo te pasa', 'Responder si tienes alergias', 'Preguntar qué debes hacer o tomar'],
    opening: "Hello, please take a seat. What seems to be the problem?",
    usefulPhrases: [
      ["I've got a headache.", 'Me duele la cabeza.'],
      ['Since yesterday / For three days.', 'Desde ayer / Desde hace tres días.'],
      ["I'm allergic to...", 'Soy alérgico a...'],
      ['What should I take?', '¿Qué debo tomar?'],
    ],
  },
  {
    id: 'weekend',
    level: 'A2',
    title: 'Contar tu fin de semana',
    emoji: '🗓️',
    scenario: 'Es lunes y una compañera de trabajo te pregunta por el fin de semana. Cuéntale lo que hiciste (en pasado) y pregúntale por el suyo.',
    aiRole: 'You are Emma, a British colleague, chatting at the coffee machine on Monday. You went hiking with your sister and watched a film. Show interest, ask follow-up questions about the user\'s weekend.',
    goals: ['Contar al menos tres cosas que hiciste usando el pasado', 'Decir qué te gustó más', 'Preguntar a Emma por su fin de semana'],
    opening: "Morning! How was your weekend? Did you do anything nice?",
    usefulPhrases: [
      ['I went to...', 'Fui a...'],
      ['We had dinner at...', 'Cenamos en...'],
      ['The best part was...', 'Lo mejor fue...'],
      ['What about you?', '¿Y tú?'],
    ],
  },
  {
    id: 'shop-return',
    level: 'A2',
    title: 'Devolver algo en una tienda',
    emoji: '🛍️',
    scenario: 'Compraste unas zapatillas hace una semana y una se ha roto. Ve a la tienda, explica el problema y pide el reembolso o un cambio.',
    aiRole: 'You are a shop assistant in a sports shop. Store policy: refunds within 30 days with receipt; without receipt only exchange. Ask for the receipt, what is wrong, and whether they prefer a refund or exchange.',
    goals: ['Explicar qué compraste y cuándo', 'Describir el problema', 'Pedir un reembolso o un cambio', 'Responder sobre el tique de compra'],
    opening: "Hi, how can I help you today?",
    usefulPhrases: [
      ['I bought these last week.', 'Compré esto la semana pasada.'],
      ["It's broken.", 'Está roto.'],
      ['Can I get a refund?', '¿Me pueden devolver el dinero?'],
      ['Here is the receipt.', 'Aquí tiene el tique.'],
    ],
  },
  {
    id: 'job-interview',
    level: 'B1',
    title: 'Entrevista de trabajo',
    emoji: '💼',
    scenario: 'Haces una entrevista para un puesto en una empresa internacional. Habla de tu experiencia, tus puntos fuertes y haz preguntas al final.',
    aiRole: 'You are Rachel, an HR manager doing a job interview in English for a position the user chooses (ask them if unclear). Ask about experience, strengths, a difficult situation they solved, and why they want the job. At the end invite their questions.',
    goals: ['Describir tu experiencia laboral', 'Explicar un punto fuerte con un ejemplo', 'Contar una situación difícil que resolviste (en pasado)', 'Hacer al menos una pregunta sobre el puesto'],
    opening: "Thanks for coming in today. To start, could you tell me a little about yourself and your experience?",
    usefulPhrases: [
      ["I've been working as... for... years.", 'Llevo... años trabajando de...'],
      ['One of my strengths is...', 'Uno de mis puntos fuertes es...'],
      ['For example, once I had to...', 'Por ejemplo, una vez tuve que...'],
      ['What would a typical day look like?', '¿Cómo sería un día normal?'],
    ],
  },
  {
    id: 'complain-flat',
    level: 'B1',
    title: 'Quejarte al casero',
    emoji: '🔧',
    scenario: 'Vives de alquiler y la calefacción lleva una semana sin funcionar. Llama al casero, explica el problema, insiste educadamente y acordad una solución con fecha.',
    aiRole: 'You are Mr Davies, a slightly busy landlord. At first you suggest waiting until next week. If the user insists politely with good reasons, you agree to send a plumber within 48 hours. Ask for details about the problem.',
    goals: ['Explicar el problema y desde cuándo ocurre', 'Explicar por qué es urgente', 'Insistir educadamente', 'Acordar una solución con fecha concreta'],
    opening: "Hello, Davies speaking. Is everything alright with the flat?",
    usefulPhrases: [
      ["The heating hasn't been working since...", 'La calefacción no funciona desde...'],
      ["I'm afraid it can't wait.", 'Me temo que no puede esperar.'],
      ['Could you send someone by...?', '¿Podría mandar a alguien antes de...?'],
    ],
  },
  {
    id: 'plan-trip',
    level: 'B1',
    title: 'Organizar un viaje con un amigo',
    emoji: '✈️',
    scenario: 'Tu amigo Jack y tú queréis hacer un viaje de cuatro días. Proponed destino, fechas y presupuesto, y poneos de acuerdo aunque tengáis gustos distintos.',
    aiRole: 'You are Jack, a British friend. You prefer cities and museums, and your budget is about 600 euros. You can travel in late May or June. Disagree a little at first, then negotiate and reach an agreement.',
    goals: ['Proponer un destino y explicar por qué', 'Hablar de fechas y presupuesto', 'Expresar acuerdo o desacuerdo educadamente', 'Llegar a un plan concreto'],
    opening: "So, where shall we go this year? I've got four days off and I'm dying to travel!",
    usefulPhrases: [
      ['How about going to...?', '¿Qué te parece ir a...?'],
      ['I see your point, but...', 'Entiendo lo que dices, pero...'],
      ["Let's meet halfway.", 'Busquemos un término medio.'],
    ],
  },
  {
    id: 'opinion-tech',
    level: 'B2',
    title: 'Debate: ¿móviles en el colegio?',
    emoji: '🗣️',
    scenario: 'En un debate, defiende tu opinión sobre si los móviles deberían prohibirse en los colegios. Da argumentos, ejemplos y responde a los contraargumentos.',
    aiRole: 'You are a debate partner who takes the opposite view to the user (ask their view first). Use reasonable counter-arguments and ask them to justify their claims. Keep turns short.',
    goals: ['Dar tu opinión clara', 'Apoyarla con al menos dos argumentos', 'Responder a un contraargumento', 'Concluir resumiendo tu postura'],
    opening: "Today's topic: should mobile phones be banned in schools? What's your position?",
    usefulPhrases: [
      ['In my view...', 'En mi opinión...'],
      ['That may be true, but...', 'Puede que sea cierto, pero...'],
      ['To sum up...', 'En resumen...'],
    ],
  },
  {
    id: 'meeting-update',
    level: 'B2',
    title: 'Reunión de trabajo: informar de un retraso',
    emoji: '📊',
    scenario: 'En una reunión con tu jefa, tienes que informar de que un proyecto va con retraso, explicar las causas y proponer un nuevo plan.',
    aiRole: 'You are Linda, the user\'s manager. You are concerned about a delayed project and the client. Ask what happened, the impact, and what the new plan is. Push for a realistic new deadline.',
    goals: ['Explicar la situación con claridad', 'Dar las causas del retraso', 'Proponer soluciones y una nueva fecha', 'Responder a las preocupaciones de Linda'],
    opening: "Thanks for joining. I hear there's an issue with the project timeline. What's going on?",
    usefulPhrases: [
      ["We're running behind schedule because...", 'Vamos con retraso porque...'],
      ['To make up for lost time, we could...', 'Para recuperar el tiempo perdido, podríamos...'],
      ['A realistic deadline would be...', 'Un plazo realista sería...'],
    ],
  },
];
