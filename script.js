// =============================================================
// CONFIGURACIÓN SUPABASE
// Reemplazá estas dos variables con los datos de tu proyecto
// Supabase > Settings > API
// =============================================================
const SUPABASE_URL = 'https://nkkyyqqqusodhwqvprik.supabase.co';   // ← cambiá esto
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5ra3l5cXFxdXNvZGh3cXZwcmlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMwMjU1MDIsImV4cCI6MjA4ODYwMTUwMn0.Gs5bdRrv9HNViruVjr8mQl4Oh2Ei1Hyryr0vxpdPPhU';                // ← cambiá esto

// Identificador único de esta empresa / instalación
// Permitirá filtrar reservas por negocio en la misma tabla
const EMPRESA_ID = 'espacio_calma_02';

// Inicializar cliente Supabase
const { createClient } = supabase;
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY);

// Lista maestra de horarios disponibles
const MASTER_HOURS = [
  '09:00', '10:00', '11:00', '12:00', '13:00', '14:00',
  '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'
];

// =============================================================
// REFERENCIAS AL DOM
// =============================================================
const modal = document.getElementById('reserva-modal');
const modalClose = document.getElementById('modal-close');
const stepForm = document.getElementById('step-form');
const stepSuccess = document.getElementById('step-success');
const closeSuccess = document.getElementById('close-success');
const form = document.getElementById('reserva-form');
const submitBtn = document.getElementById('submit-btn');
const spinner = submitBtn.querySelector('.btn-spinner');
const formError = document.getElementById('form-error');

// =============================================================
// ABRIR / CERRAR MODAL
// =============================================================
function openModal(servicioPreseleccionado = '') {
  modal.classList.add('is-open');
  document.body.style.overflow = 'hidden';

  // Si se llamó desde un card de servicio, preseleccionar el select
  if (servicioPreseleccionado) {
    const selectServicio = document.getElementById('servicio');
    selectServicio.value = servicioPreseleccionado;
  }

  // Establecer fecha mínima = hoy
  const fechaInput = document.getElementById('fecha');
  if (!fechaInput.min) {
    const hoy = new Date().toISOString().split('T')[0];
    fechaInput.min = hoy;
  }
}

function closeModal() {
  modal.classList.remove('is-open');
  document.body.style.overflow = '';
}

function resetModal() {
  stepForm.hidden = false;
  stepSuccess.hidden = true;
  form.reset();
  formError.hidden = true;
  document.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));

  // Reset del selector de horas
  const horaSelect = document.getElementById('hora');
  horaSelect.disabled = true;
  horaSelect.innerHTML = '<option value="">– Seleccioná primero una fecha –</option>';
}

// Botón X para cerrar
modalClose.addEventListener('click', closeModal);

// Cerrar al hacer clic fuera del modal-box
modal.addEventListener('click', (e) => {
  if (e.target === modal) closeModal();
});

// Cerrar con Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
});

// Botón Cerrar en pantalla de éxito
closeSuccess.addEventListener('click', () => {
  closeModal();
  resetModal();
});

// =============================================================
// BOTONES QUE ABREN EL MODAL
// Todos los elementos con .open-modal-btn
// =============================================================
document.querySelectorAll('.open-modal-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    resetModal();

    // Si el botón está dentro de una service-card, preseleccionar el servicio
    const card = btn.closest('[data-servicio]');
    const servicio = card ? card.dataset.servicio : '';

    openModal(servicio);
  });
});

// Escuchar cambios en la fecha para cargar horarios disponibles
document.getElementById('fecha').addEventListener('change', async (e) => {
  const fecha = e.target.value;
  const horaSelect = document.getElementById('hora');

  if (!fecha) {
    horaSelect.disabled = true;
    horaSelect.innerHTML = '<option value="">– Seleccioná primero una fecha –</option>';
    return;
  }

  // Estado de carga
  horaSelect.disabled = true;
  horaSelect.innerHTML = '<option value="">Cargando horarios...</option>';

  try {
    // Consultar reservas existentes para esa fecha (sin importar el estado si queremos bloquear todo)
    // Pero solo para nuestra empresa
    const { data: ocupados, error } = await supabaseClient
      .from('aareservas')
      .select('hora_reserva')
      .eq('fecha_reserva', fecha)
      .eq('empresa_id', EMPRESA_ID)
      .neq('estado', 'Cancelado'); // No bloqueamos los que fueron cancelados

    if (error) throw error;

    const horasOcupadas = (ocupados || []).map(r => r.hora_reserva.slice(0, 5));

    // Filtrar y renderizar
    horaSelect.innerHTML = '<option value="">– Elegí un horario –</option>';
    let hayDisponibles = false;

    MASTER_HOURS.forEach(h => {
      const estaOcupado = horasOcupadas.includes(h);
      if (!estaOcupado) {
        const opt = document.createElement('option');
        opt.value = h;
        opt.textContent = `${h} hs`;
        horaSelect.appendChild(opt);
        hayDisponibles = true;
      }
    });

    if (!hayDisponibles) {
      horaSelect.innerHTML = '<option value="">No hay horarios disponibles para hoy</option>';
      horaSelect.disabled = true;
    } else {
      horaSelect.disabled = false;
    }

  } catch (err) {
    console.error('Error al cargar horarios:', err);
    horaSelect.innerHTML = '<option value="">Error al cargar horarios</option>';
  }
});

// =============================================================
// VALIDACIÓN SIMPLE DEL FORMULARIO
// =============================================================
function validarForm() {
  const campos = ['nombre', 'telefono', 'servicio', 'modalidad', 'fecha', 'hora'];
  let valido = true;

  campos.forEach(id => {
    const el = document.getElementById(id);
    el.classList.remove('is-invalid');
    if (!el.value.trim()) {
      el.classList.add('is-invalid');
      valido = false;
    }
  });

  return valido;
}

// =============================================================
// ENVÍO DEL FORMULARIO → SUPABASE
// =============================================================
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  formError.hidden = true;

  if (!validarForm()) {
    formError.textContent = 'Por favor completá todos los campos obligatorios (*).';
    formError.hidden = false;
    return;
  }

  // Estado de carga
  submitBtn.disabled = true;
  submitBtn.querySelector('span').textContent = 'Enviando...';
  spinner.hidden = false;

  // Armar objeto para insertar
  const reserva = {
    empresa_id: EMPRESA_ID,
    nombre_cliente: document.getElementById('nombre').value.trim(),
    email_cliente: document.getElementById('email').value.trim() || null,
    telefono_cliente: document.getElementById('telefono').value.trim(),
    servicio: document.getElementById('servicio').value,
    modalidad: document.getElementById('modalidad').value,
    fecha_reserva: document.getElementById('fecha').value,
    hora_reserva: document.getElementById('hora').value,
    mensaje: document.getElementById('mensaje').value.trim() || null,
    estado: 'Pendiente'
  };

  try {
    const { error } = await supabaseClient
      .from('aareservas')
      .insert([reserva]);

    if (error) throw error;

    // Éxito
    stepForm.hidden = true;
    stepSuccess.hidden = false;

  } catch (err) {
    console.error('Error al guardar reserva:', err);
    formError.textContent = 'Hubo un problema al guardar la reserva. Intente nuevamente o contáctenos por WhatsApp.';
    formError.hidden = false;
  } finally {
    submitBtn.disabled = false;
    submitBtn.querySelector('span').textContent = 'Confirmar reserva';
    spinner.hidden = true;
  }
});

// =============================================================
// INTERSECTION OBSERVER — ANIMACIONES AL HACER SCROLL
// =============================================================
document.addEventListener("DOMContentLoaded", function () {
  const observerOptions = {
    root: null,
    rootMargin: "0px",
    threshold: 0.15,
  };

  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        obs.unobserve(entry.target);
      }
    });
  }, observerOptions);

  document.querySelectorAll(".fade-up, .fade-in, .fade-left, .fade-right").forEach((el) => {
    observer.observe(el);
  });

  // Efecto en Navbar al hacer scroll
  const header = document.querySelector("header");
  window.addEventListener("scroll", () => {
    if (window.scrollY > 50) {
      header.style.boxShadow = "0 4px 20px rgba(0,0,0,0.05)";
      header.style.background = "rgba(255, 255, 255, 0.95)";
    } else {
      header.style.boxShadow = "none";
      header.style.background = "rgba(250, 250, 250, 0.8)";
    }
  });
});
