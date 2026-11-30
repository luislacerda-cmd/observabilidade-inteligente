// Valida os workflows contra as definições reais dos nós do n8n instalado.
const fs = require('fs');
const path = require('path');
const { NodeHelpers } = require('n8n-workflow');

const pacotes = ['n8n-nodes-base', '@n8n/n8n-nodes-langchain'];
const tipos = {};
for (const p of pacotes) {
  const base = path.dirname(require.resolve(p + '/package.json'));
  const pkg = require(p + '/package.json');
  const prefixo = p === 'n8n-nodes-base' ? 'n8n-nodes-base.' : '@n8n/n8n-nodes-langchain.';
  for (const arq of pkg.n8n.nodes) {
    let mod;
    try { mod = require(path.join(base, arq)); } catch (e) { continue; }
    for (const Cls of Object.values(mod)) {
      if (typeof Cls !== 'function') continue;
      let inst;
      try { inst = new Cls(); } catch (e) { continue; }
      const desc = inst.description || inst.baseDescription;
      if (!desc || !desc.name) continue;
      tipos[prefixo + desc.name] = inst;
    }
  }
}

const { convertNodeToAiTool } = require('n8n/dist/tool-generation/ai-tools');
const { deepCopy } = require('n8n-workflow');
function descricao(tipo, versao) {
  const inst = tipos[tipo];
  if (!inst && tipo.endsWith('Tool') && tipos[tipo.slice(0, -4)]) {
    const d = descricao(tipo.slice(0, -4), versao);
    if (!d || d.erroVersao) return d;
    if (!d.usableAsTool) return { erroVersao: 'versão base não é usableAsTool' };
    const copia = typeof d.usableAsTool === 'object' ? { ...deepCopy(d), ...d.usableAsTool.replacements } : deepCopy(d);
    return convertNodeToAiTool({ description: copia }).description;
  }
  if (!inst) return null;
  if (inst.nodeVersions) {
    const v = inst.nodeVersions[versao];
    return v ? v.description : { erroVersao: Object.keys(inst.nodeVersions).join(', ') };
  }
  const vs = [].concat(inst.description.version);
  return vs.includes(versao) ? inst.description : { erroVersao: vs.join(', ') };
}

const dir = process.argv[2];
let total = 0;
for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json')).sort()) {
  const wf = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  console.log('\n== ' + f);
  for (const n of wf.nodes) {
    if (n.type.endsWith('stickyNote')) continue;
    const d = descricao(n.type, n.typeVersion);
    if (!d) { console.log(`  ✗ ${n.name}: tipo inexistente ${n.type}`); total++; continue; }
    if (d.erroVersao) { console.log(`  ✗ ${n.name}: versão ${n.typeVersion} não existe (há: ${d.erroVersao})`); total++; continue; }
    // parâmetros desconhecidos (nível de topo)
    const conhecidos = new Set(d.properties.map(p => p.name));
    const desconhecidos = Object.keys(n.parameters).filter(k => !conhecidos.has(k));
    const params = NodeHelpers.getNodeParameters(d.properties, n.parameters, true, false, n, d);
    const issues = NodeHelpers.getNodeParametersIssues(d.properties, { ...n, parameters: params || n.parameters }, d) || {};
    const pi = issues.parameters ? Object.entries(issues.parameters).map(([k, v]) => `${k}: ${v.join('; ')}`) : [];
    // valores de options inválidos (nível de topo)
    const opcoes = [];
    for (const p of d.properties) {
      if (p.type === 'options' && n.parameters[p.name] !== undefined && typeof n.parameters[p.name] === 'string' && !String(n.parameters[p.name]).startsWith('=')) {
        const visivel = NodeHelpers.displayParameter(n.parameters, p, n, d);
        if (visivel && p.options && !p.options.some(o => o.value === n.parameters[p.name])) opcoes.push(`${p.name}="${n.parameters[p.name]}" (válidos: ${p.options.map(o => o.value).join(', ')})`);
      }
    }
    const problemas = [...desconhecidos.map(k => 'parâmetro desconhecido: ' + k), ...pi, ...opcoes];
    if (problemas.length) { total += problemas.length; console.log(`  ✗ ${n.name} (${n.type.split('.').pop()} v${n.typeVersion})\n      - ` + problemas.join('\n      - ')); }
    else console.log(`  ✓ ${n.name}`);
  }
}
console.log(`\nProblemas encontrados: ${total}`);
