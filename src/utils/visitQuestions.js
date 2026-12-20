// These keys are stored on the visit and on the photos. Keep them stable across releases.
export const pending = 'Por verificar';
export const segments = {
  Residencial: ['Consumo diurno del hogar', 'Bajo', 'Medio', 'Alto', pending],
  Comercial: ['Horario de operación', 'Diurno', 'Nocturno', 'Mixto', '24 horas', pending],
  Industrial: ['Turnos de producción', 'Un turno', 'Dos turnos', 'Tres turnos', 'Continuo', pending],
};
export const supplies = ['Monofásico', 'Bifásico', 'Trifásico', pending];
const voltages = ['120 V', '120/208 V', '120/240 V', '127/220 V', '220 V', '240 V', '277/480 V', '440 V', '480 V'];
const amps = [15, 20, 25, 30, 32, 40, 50, 60, 63, 70, 80, 90, 100, 125, 150, 160, 175, 200, 225, 250, 300, 315, 350, 400, 500, 600, 630, 800, 1000, 1200, 1600, 2000, 2500, 3200];
const lengths = [1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200];
const condition = ['Buen estado aparente', 'Deterioro visible', 'Requiere intervención', 'Sin acceso'];
const routes = ['Tubería existente', 'Tubería nueva', 'Bandeja existente', 'Bandeja nueva', 'Aérea', 'Subterránea', 'Mixta'];
const yesNo = ['Sí', 'No'];

function pick(id, label, options, photo, other = false) {
  return { id, label, options: [...new Set([...options, pending])], photo, other };
}

function measure(id, label, unit, values, photo, min = 0.001, max = 100000) {
  return { ...pick(id, label, values.map(String), photo), unit, min, max };
}

function count(id, label, start, end) {
  return pick(id, label, Array.from({ length: end - start + 1 }, (_, i) => String(i + start)));
}

function group(id, title, fields) {
  return { id, title, fields };
}

function repeated(answers, key, name, fields) {
  const total = Number(answers[key]);
  if (!Number.isInteger(total) || total < 1 || total > 12) return [];
  return Array.from({ length: total }, (_, index) => {
    const prefix = key + (index + 1);
    const visible = fields.filter(field => {
      if (field.id === 'purlinSpacing') return answers[prefix + '_purlin'] !== 'Sin correas';
      if (field.id === 'beamSpacing') return answers[prefix + '_beam'] !== 'Sin vigas';
      return true;
    });
    return group(prefix, name + ' ' + (index + 1), visible.map(field => ({
      ...field, id: prefix + '_' + field.id,
    })));
  });
}

function electrical(advanced) {
  return group('electrical', 'Medición y acometida', [
    { id: 'meter', label: 'Serial del medidor', text: true, photo: 'Medidor con serial legible' },
    pick('supply', 'Tipo de servicio', supplies, 'Identificación del servicio'),
    pick('voltage', 'Tensión nominal', voltages, 'Placa de tensión', true),
    pick('box', 'Tipo de caja de medición', ['Metálica empotrada', 'Metálica sobrepuesta', 'Policarbonato', 'Gabinete de medida', 'Banco de medidores'], 'Caja y acceso', true),
    measure('breaker', 'Breaker principal', 'A', amps, 'Placa del interruptor principal'),
    pick('poles', 'Polos del breaker', ['1P', '2P', '3P', '4P'], 'Marcación de polos'),
    pick('gauge', 'Calibre de acometida', ['12 AWG', '10 AWG', '8 AWG', '6 AWG', '4 AWG', '2 AWG', '1 AWG', '1/0 AWG', '2/0 AWG', '3/0 AWG', '4/0 AWG', '250 kcmil', '350 kcmil', '500 kcmil'], 'Marcación del conductor', true),
    pick('material', 'Material del conductor', ['Cobre', 'Aluminio', 'Mixto'], 'Identificación del material', true),
    measure('distance', 'Longitud de acometida', 'm', lengths, 'Recorrido de la acometida'),
    ...(advanced ? [
      pick('meterType', 'Esquema de medición', ['Directa', 'Semidirecta', 'Indirecta'], 'Placa o esquema del medidor', true),
      count('parallel', 'Conductores en paralelo por fase', 1, 8),
      pick('diagram', 'Diagrama unifilar', ['Actualizado', 'Desactualizado', 'No disponible']),
      measure('demand', 'Demanda máxima registrada', 'kW', [10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 1000], null, 0.01, 1000000),
    ] : []),
  ]);
}

function distribution(a, industrial) {
  return [
    group('panels', 'Tablero general y distribución', [
      pick('board', 'Estado del tablero general', condition, 'Vista general del tablero'),
      measure('bus', 'Capacidad nominal del barraje', 'A', amps, 'Placa del barraje'),
      pick('spare', 'Reserva para protecciones', ['Sin espacio', '1 polo', '2 polos', '3 polos', '4 o más polos'], 'Espacio disponible'),
      pick('connection', 'Punto de conexión propuesto', ['Tablero general', 'Subtablero', 'Tablero nuevo', 'Subestación'], 'Punto de conexión', true),
      count('panel', 'Subtableros relevantes para el proyecto', 0, 12),
      ...(industrial ? [
        pick('loads', 'Cargas predominantes', ['Motores', 'Variadores de frecuencia', 'Hornos', 'Refrigeración', 'Proceso continuo', 'Mixtas'], 'Cargas de proceso', true),
        pick('reactive', 'Compensación de reactiva', ['Sin banco', 'Banco fijo', 'Banco automático', 'Filtro activo'], 'Banco o filtro', true),
        pick('quality', 'Estudio de calidad de energía', ['Disponible', 'Pendiente', 'No realizado']),
        pick('shutdown', 'Ventana de desconexión', ['Diurna', 'Nocturna', 'Fin de semana', 'Parada de planta', 'Sin ventana acordada'], null, true),
      ] : []),
    ]),
    ...repeated(a, 'panel', 'Subtablero', [
      { id: 'name', label: 'Identificación o ubicación', text: true, photo: 'Identificación y vista general' },
      pick('voltage', 'Tensión del subtablero', voltages, 'Placa de tensión', true),
      measure('breaker', 'Protección de entrada', 'A', amps, 'Interruptor de entrada'),
      pick('condition', 'Estado y reserva', ['Disponible', 'Sin espacio', 'Requiere adecuación', 'Sin acceso'], 'Estado y espacio libre'),
      measure('run', 'Recorrido hasta el tablero general', 'm', lengths, 'Ruta al tablero general'),
    ]),
    group('backup', 'Transferencias y respaldo', [
      pick('generator', 'Respaldo existente', ['Ninguno', 'Planta eléctrica', 'UPS', 'Planta y UPS', 'Baterías'], 'Equipo de respaldo', true),
      ...(a.generator && !['Ninguno', pending].includes(a.generator)
        ? [measure('backupPower', 'Potencia aparente de respaldo', 'kVA', [5, 10, 20, 30, 45, 75, 100, 150, 250, 500, 1000], 'Placa de respaldo')] : []),
      count('transfer', 'Número de transferencias', 0, 6),
      pick('export', 'Restricción de inyección reportada', ['Sin restricción reportada', 'Cero exportación', 'Límite de potencia']),
      ...(a.export === 'Límite de potencia' ? [measure('exportLimit', 'Límite informado', 'kW', [10, 30, 50, 100, 200, 500])] : []),
    ]),
    ...repeated(a, 'transfer', 'Transferencia', [
      pick('type', 'Tipo de transferencia', ['Manual', 'Automática (ATS)', 'Estática (STS)'], 'Transferencia y placa', true),
      measure('rating', 'Corriente nominal', 'A', amps, 'Marcación de corriente'),
      pick('side', 'Punto propuesto respecto a la transferencia', ['Antes, lado de red', 'Después, lado de carga', 'En otro circuito'], 'Esquema del punto propuesto'),
      pick('isolation', 'Enclavamiento documentado', ['Mecánico', 'Eléctrico', 'Ambos', 'Sin evidencia'], 'Identificación del enclavamiento'),
      measure('run', 'Recorrido hasta el punto de conexión', 'm', lengths, 'Ruta de conexión', 0),
    ]),
    group('substation', 'Transformación y red', [
      pick('grid', 'Nivel de tensión de suministro', ['Baja tensión', 'Media tensión', 'Alta tensión']),
      count('trafo', 'Transformadores asociados', 0, 6),
    ]),
    ...repeated(a, 'trafo', 'Transformador', [
      pick('owner', 'Propiedad', ['Operador de red', 'Cliente', 'Compartido'], null, true),
      pick('type', 'Tipo de transformador', ['Poste', 'Pedestal', 'Seco interior', 'En aceite en subestación'], 'Vista exterior del transformador', true),
      measure('capacity', 'Potencia de placa', 'kVA', [10, 15, 25, 30, 37.5, 45, 50, 75, 112.5, 150, 225, 300, 400, 500, 630, 750, 1000, 1250, 1500, 2000, 2500], 'Placa de características'),
      pick('primary', 'Tensión primaria', ['4,16 kV', '11,4 kV', '13,2 kV', '13,8 kV', '33 kV', '34,5 kV', '44 kV'], 'Placa de tensión primaria', true),
      pick('secondary', 'Tensión secundaria', voltages, 'Placa de tensión secundaria', true),
      measure('run', 'Distancia al tablero general', 'm', lengths, 'Recorrido del alimentador'),
      ...(industrial ? [
        measure('impedance', 'Impedancia de placa', '%', [3, 4, 4.5, 5, 5.5, 6, 7, 8], 'Impedancia en la placa', .001, 100),
        pick('cooling', 'Enfriamiento', ['AN', 'AF', 'ONAN', 'ONAF'], 'Datos de enfriamiento', true),
      ] : []),
    ]),
  ];
}

function grounding(a, advanced) {
  return group('grounding', 'Puesta a tierra y protecciones', [
    pick('ground', 'Sistema de puesta a tierra', ['Varilla', 'Malla', 'Anillo', 'Combinado', 'No identificado'], 'Punto de tierra visible', true),
    ...(advanced ? [
      pick('bonding', 'Barra equipotencial', ['Identificada', 'No identificada', 'Deteriorada'], 'Barra y conexiones visibles'),
      measure('earthRun', 'Distancia al punto de tierra', 'm', lengths, 'Ruta del conductor de tierra', 0),
      pick('earthTest', 'Medición de tierra documentada', yesNo),
      ...(a.earthTest === 'Sí' ? [
        measure('resistance', 'Resistencia según informe', 'Ω', [1, 2, 3, 5, 10, 15, 20, 25], null, 0),
        pick('testAge', 'Antigüedad del informe', ['Menos de 6 meses', '6 a 12 meses', 'Más de 12 meses']),
      ] : []),
      pick('lightning', 'Protección externa contra rayos', ['Presente', 'No observada'], 'Sistema de protección'),
    ] : []),
    pick('spd', 'Protección contra sobretensiones (DPS)', ['Tipo 1', 'Tipo 2', 'Tipo 1+2', 'No observada'], 'Identificación del DPS', true),
  ]);
}

function roofs(a, advanced) {
  return [
    group('site', 'Acceso y superficies', [
      pick('access', 'Acceso a cubierta', ['Escalera fija', 'Escalera portátil', 'Plataforma elevadora', 'Andamio', 'Desde el suelo', 'Sin acceso'], 'Acceso y maniobras', true),
      ...(advanced ? [
        pick('lifting', 'Medio de izaje previsto', ['Manual', 'Malacate', 'Grúa', 'Montacargas', 'No aplica'], 'Zona de izaje', true),
        pick('lifeline', 'Línea de vida', ['Con documentación', 'Sin documentación', 'No observada', 'No aplica'], 'Línea de vida visible'),
        pick('study', 'Revisión estructural documentada', ['Disponible', 'Pendiente', 'Sin estudio']),
      ] : []),
      count('roof', 'Cubiertas o zonas con geometría diferente', 1, 8),
    ]),
    ...repeated(a, 'roof', 'Cubierta o zona', [
      ...(Number(a.roof) > 1 ? [
        pick('zone', 'Ubicación de la zona', ['Nave principal', 'Nave secundaria', 'Administración', 'Parqueadero', 'Frente', 'Fondo', 'Costado derecho', 'Costado izquierdo'], 'Vista de la zona', true),
      ] : []),
      pick('type', 'Material de cubierta', ['Metálica trapezoidal', 'Standing seam', 'Panel sándwich', 'Fibrocemento', 'Teja de barro', 'Losa de concreto', 'Suelo'], 'Vista general de la superficie', true),
      pick('structure', 'Estructura portante', ['Acero', 'Madera', 'Concreto', 'Mixta', 'No aplica'], 'Estructura vista desde abajo', true),
      measure('area', 'Área útil sin obstáculos', 'm²', [10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500, 750, 1000, 2000, 5000], 'Área disponible y obstáculos', 0, 1000000),
      pick('orientation', 'Orientación', ['Norte', 'Noreste', 'Este', 'Sureste', 'Sur', 'Suroeste', 'Oeste', 'Noroeste', 'Horizontal']),
      pick('shade', 'Sombras observadas', ['Sin sombra visible', 'Vegetación', 'Edificaciones', 'Equipos en cubierta', 'Varias fuentes'], 'Obstáculos y sombras', true),
      ...(advanced ? [
        measure('height', 'Altura de instalación', 'm', lengths, 'Altura y fachada', 0),
        measure('pitch', 'Inclinación', '°', [0, 5, 10, 15, 20, 25, 30, 35, 40, 45], null, 0, 90),
        pick('condition', 'Estado de cubierta', condition, 'Corrosión, filtraciones o daños'),
        pick('purlin', 'Perfil de las correas', ['C', 'Z', 'I', 'Tubular', 'Madera', 'Sin correas'], 'Sección de la correa', true),
        measure('purlinSpacing', 'Distancia entre ejes de correas', 'm', [.5, .6, .8, 1, 1.2, 1.25, 1.4, 1.5, 1.6, 1.8, 2, 2.5, 3], 'Separación de correas con escala', .001, 100),
        pick('beam', 'Tipo de viga principal', ['Perfil I o H', 'Cercha', 'Tubular', 'Concreto', 'Madera', 'Sin vigas'], 'Detalle de vigas y apoyos', true),
        measure('beamSpacing', 'Distancia entre ejes de vigas', 'm', [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15], 'Separación de vigas con escala', .001, 100),
        pick('fastening', 'Fijación existente', ['Tornillos', 'Grapas', 'Soldadura', 'Engatillada', 'No aplica'], 'Detalle de fijación', true),
      ] : []),
      measure('dc', 'Recorrido DC hasta el inversor', 'm', lengths, 'Ruta desde esta cubierta'),
    ]),
  ];
}

export function visitSections(segment, a = {}) {
  const industrial = segment === 'Industrial';
  const advanced = industrial || segment === 'Comercial';
  return [
    electrical(advanced),
    ...(advanced ? distribution(a, industrial) : []),
    grounding(a, advanced),
    group('routes', 'Inversor y recorridos', [
      pick('inverter', 'Ubicación prevista del inversor', ['Interior ventilado', 'Cuarto eléctrico', 'Exterior protegido', 'Exterior expuesto', 'Sin espacio definido'], 'Espacio disponible', true),
      measure('ac', 'Recorrido AC hasta el punto de conexión', 'm', lengths, 'Ruta de corriente alterna'),
      pick('route', 'Canalización prevista', routes, 'Pasos, bandejas y ductos', true),
      ...(advanced ? [
        pick('crossings', 'Obra civil necesaria', ['Sin obra aparente', 'Excavación', 'Cruce de vía', 'Perforaciones', 'Varios trabajos'], 'Obstáculos en el recorrido', true),
        pick('network', 'Red para monitoreo', ['Wi-Fi', 'Ethernet', 'Red móvil', 'Sin cobertura'], null, true),
        measure('dataRun', 'Distancia hasta el medidor de monitoreo', 'm', lengths, 'Recorrido de comunicaciones', 0),
      ] : []),
    ]),
    ...roofs(a, advanced),
  ];
}
