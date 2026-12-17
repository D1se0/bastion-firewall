// El simulador de la web ES el de la herramienta (ui/js/sim.js): una sola fuente de verdad.
// Se carga como texto y se evalúa con el contrato CommonJS que ya soporta ese archivo.
import source from '../../../ui/js/sim.js?raw';

const module = { exports: {} };
new Function('module', source).call({}, module);

export const { evaluate, match, inNet, inPorts } = module.exports;
