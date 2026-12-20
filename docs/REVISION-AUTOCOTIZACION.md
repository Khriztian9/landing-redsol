# REDSOLAR · De la estimación al proyecto instalado

La prioridad es medir cuánto cambia cada propuesta entre la web, la visita y la venta. Mantener la referencia de Firestore en pantalla, PDF y visita permite comparar el mismo proyecto. El siguiente dato que conviene guardar es el **precio técnico aprobado**, incluso cuando el cliente no compra.

## Qué muestra el código

Revisión del sitio en `82169927` y del motor [CASH en 8d7dbc5](https://github.com/Khriztian9/CASH/blob/8d7dbc5ee8d8abcb9f9850fdc84e8653e56973ee/procesador_factura.py). Se ejecutó el cálculo local, sin facturas reales en las simulaciones de precio. Los valores siguientes describen el algoritmo. Para medir el error comercial hace falta contrastarlos con presupuestos aprobados y costes reales.

### 1. Prioridad alta · Cotizar equipos instalables

`_calculos_colombia` (líneas 84–128) calcula una potencia objetivo y la multiplica por un precio por kWp. Después redondea hacia arriba la cantidad de paneles de 580 W. La generación usa la potencia objetivo. Al seleccionar el inversor busca la potencia nominal más cercana.

| Consumo mensual | Objetivo | Paneles | Potencia de los módulos | Inversor propuesto |
|---|---:|---:|---:|---:|
| 100 kWh | 0,87 kWp | 2 | 1,16 kWp | 1,6 kW |
| 330 kWh | 2,88 kWp | 5 | 2,90 kWp | 3 kW |
| 500 kWh | 4,36 kWp | 8 | 4,64 kWp | 4,6 kW |
| 20.000 kWh | 174,29 kWp | 301 | 174,58 kWp | 125 kW |

Prueba con cobertura objetivo del 100 %, servicio residencial, conexión a red, estructura trapezoidal, fibrocemento y Risaralda. La última fila es una prueba del límite del catálogo. La diferencia en kWp no equivale directamente al error de precio.

**Siguiente cambio en CASH.** Separar potencia objetivo y potencia instalable. Elegir módulos y combinaciones de inversores compatibles con la red, tensiones, corrientes, cadenas, área y fichas de equipos. Si faltan datos para validar la combinación, mostrar el motivo de revisión técnica. Presupuestar componentes, instalación, desplazamiento, trámites y adecuaciones, con precios y vigencia por versión. Para un híbrido, especificar cargas críticas, autonomía y batería antes de valorar el respaldo.

### 2. Prioridad alta · Simplificar lo que se pide al cliente

En `Cotizadorfactura.jsx` se presentan estructura, cubierta, ubicación, inversor y cobertura. Algunos tienen valores preseleccionados que alteran el precio. Con 500 kWh, el motor actual aplica 10 % por fibrocemento y 0 % por trapezoidal. A igualdad de lo demás son $1.874.800 COP de diferencia. Una opción preseleccionada puede pesar más que la precisión de la lectura del consumo.

- Empezar con factura o consumo, municipio y objetivo (ahorro o respaldo). Mantener la matrícula automática al subir PDF.
- Dar ejemplos visuales de cubierta y una opción «No sé». Cuando exista incertidumbre, cotizar escenarios documentados. Evitar un margen porcentual arbitrario.
- Ofrecer «Solicitar visita» después del resultado. Enviar solo la referencia y los datos de contacto que el cliente autorice. El superusuario asignaría la oportunidad al asesor sin abrirle la colección de cotizaciones públicas.
- Mantener una referencia única y un resumen de los supuestos. El PDF y la pantalla ya comparten el ID de la cotización en esta entrega.

### 3. Prioridad alta · Validar consumo, generación y ahorro por separado

El lector de CASH toma la primera página, busca pares mes–consumo, lee datos por posición y busca la tarifa por patrón numérico. El tipo de servicio puede caer en residencial por defecto. Preparar muestras anonimizadas por operador con consumo, tarifa, servicio y periodos esperados. Comprobar meses duplicados, lecturas parciales, facturas escaneadas y cambios de plantilla. Si el cálculo carece de consumo fiable, ofrecer entrada manual.

El cálculo usa 4,5 horas sol pico, rendimiento del 85 % y un rango anual fijo de 1.300 a 1.600 kWh/kWp. La ubicación cambia el coste, pero no la producción. Incorporar recurso solar por municipio y pérdidas por orientación y sombras. Contrastar con producción medida en instalaciones propias comparables.

El simulador financiero y `modelo_financiero.py` ya separan autoconsumo y excedentes. Reutilizar esa lógica con el perfil de uso y tarifas verificadas, indicando cargos que siguen vigentes. Presentar por separado producción, energía aprovechada en sitio, excedentes y ahorro. Una cobertura energética del 100 % no implica factura de cero pesos.

### 4. Operación y seguridad

- La web guarda el resultado en Firestore desde el navegador. Las reglas de cotización validan la matrícula, pero el cliente puede declarar el modo y el precio. Para emitir propuestas vinculantes recalcular y versionar en un servicio confiable. En privadas, exigir que el propietario al crear sea el UID autenticado y que no cambie al editar.
- La aplicación supone que toda cuenta autenticada es de asesor. Antes de abrir registro de clientes, separar los roles con permisos administrados en servidor. Revisar la necesidad de consultar IP mediante ipify, la información enviada a Render y la política de conservación.
- La consulta de visitas lee las fichas autorizadas y busca en memoria. Las fotos solo se descargan al abrir una ficha. Al crecer la cartera, paginar por fecha con filtros indexados y medir lecturas, almacenamiento y transferencia.
- Existe un aviso de tamaño de paquetes en la compilación. Medir el tiempo desde el envío hasta el resultado en móvil y diferenciar la espera de Render, lectura local del PDF y escritura de Firestore. PDF.js ya se carga bajo demanda.

## Cómo medir si mejora

En cada visita conservar referencia, versión de cálculo, valor web, valor técnico con el mismo alcance, precio de venta, capacidad definida y causa de ajuste. Separar descuentos y ampliaciones solicitadas por el cliente. Para cada segmento y municipio, publicar tamaño de muestra, mediana y percentil 90 del error absoluto relativo `|web - técnico| / técnico` con valor técnico positivo. Revisar además el signo del error para detectar subcotización. Medir conversión de inicio a resultado, resultado a solicitud, solicitud a visita y visita a venta. Validar la siguiente versión con proyectos que no se usaron para ajustar los precios.

## Activación de Visitas

1. Comparar `firestore.rules` con las reglas publicadas. Si ya está activo el módulo de visitas, reemplazar el bloque completo `match /technicalVisits/{visitId}`, incluido `match /photos/{slot}`, hasta antes del cierre global `match /{document=**}`. Conservar las funciones existentes `isOwner`, `visitReader`, `visitText` y `visitProfile`. Publicar las reglas antes de actualizar la web. Para una primera instalación incorporar también las funciones de visitas del archivo.
2. Integrar la web y abrir `/visitas` o entrar desde la ficha de un cliente del CRM. Desde el CRM se registra una actividad al guardar. Desde el menú se puede crear una ficha independiente.
3. Verificar con dos asesores y el superusuario. Solo el autor y el superusuario leen una visita y sus fotos. El superusuario no obtiene acceso al CRM ajeno. Las fichas se crean sin edición ni eliminación desde el sitio. Para otra inspección se registra otra visita.
4. Las imágenes autorizadas se convierten en JPEG sin los metadatos originales, con lado mayor de hasta 1.920 píxeles y máximo de 245.000 bytes por foto. Se guardan de 1 a 16 en documentos separados bajo `technicalVisits/{id}/photos`. La aplicación escribe ficha, imágenes y actividad en un lote. Se necesita conexión para confirmar el guardado. Revisar legibilidad antes de guardar y definir retención o eliminación administrativa según la política de la empresa. No se necesita habilitar Firebase Storage.
5. El formulario registra datos de campo para evaluación. No dimensiona protecciones ni certifica la instalación. Las visitas no cambian precios automáticamente.

### Inspección por preguntas (versión 2)

- Cada medida tiene valores frecuentes y la opción «Otro valor exacto». Usar la unidad que indica la etiqueta. Registrar la separación entre ejes de correas y de vigas en metros (por ejemplo, 85 cm equivalen a 0,85 m). Si se declara que no hay vigas o correas, se omite la medida correspondiente. Si no se conoce el dato o no es seguro obtenerlo, seleccionar «Por verificar».
- Comercial e industrial admiten hasta 12 subtableros, 6 transferencias y 6 transformadores. Cada segmento admite hasta 8 cubiertas o zonas. Registrar zonas distintas si difieren las pendientes, sombras, estructura o recorridos. Al reducir la cantidad se conservan las primeras fichas. Se advierte antes de descartar respuestas o fotos exclusivas. Para instalaciones mayores, registrar una visita adicional con la misma referencia y aclarar el sector en las observaciones.
- Usar el botón de foto en cada pregunta para abrir la cámara o la galería. Se puede asociar una misma imagen a varias preguntas sin duplicar el archivo. Al desvincularla de la última pregunta se retira de la visita. Las fotos son sugerencias por pregunta, con una obligatoria por visita. La revisión de cierre permite volver a los pendientes sin bloquear por falta de una foto específica.
- La ficha guarda `version: 2` y el mapa `answers`. Las fotos de la subcolección guardan los identificadores de las preguntas en `fields`. Ejemplo: `roof2_purlinSpacing` corresponde a la separación de correas de la segunda zona. La aplicación valida los campos activos. Firestore comprueba permisos, estructura básica, tamaño y asociación con claves de la ficha. La versión anterior sigue disponible con su galería por categorías, sin inferir enlaces ni migrar fotos.
- Verificar con `node --test tests/{crm,matricula,visits}.test.js` y las pruebas de emulador de `tests/crm.rules.test.js`. El máximo por lote se comprobó con 16 fotos, una visita y su actividad de CRM.
