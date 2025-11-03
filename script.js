// Configuração para PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.11.338/pdf.worker.min.js`;

// ================================================================
// O "CAPACETE" (DOMContentLoaded) FOI REMOVIDO
// O código agora roda imediatamente, o que corrige o bug.
// ================================================================

// Mapeamento dos elementos do DOM
const pdfInput = document.getElementById('pdf-input');
const statusDiv = document.getElementById('status');
const listaArquivosUl = document.getElementById('lista-arquivos');
const filtroArquivosInput = document.getElementById('filtro-arquivos');
const nomeArquivoAtivoDiv = document.getElementById('nome-arquivo-ativo');
const textoExtraidoDiv = document.getElementById('texto-extraido');
const btnLimparLista = document.getElementById('btn-limpar-lista');
const pistaCorrida = document.getElementById('pista-corrida');

// Elementos da Tabela Manual
const tabelaDadosManual = document.getElementById('tabela-dados-manual');
const btnCopiarTabelaManual = document.getElementById('btn-copiar-tabela-manual');
const btnLimparTabelaManual = document.getElementById('btn-limpar-tabela-manual');
const btnAddLinhaManual = document.getElementById('btn-add-linha-manual');
const btnAddColunaManual = document.getElementById('btn-add-coluna-manual');

// Elementos da Ferramenta Pescador
const buscaInput = document.getElementById('busca-input-inteligente');
const btnBuscaAnterior = document.getElementById('btn-busca-anterior');
const btnBuscaProximo = document.getElementById('btn-busca-proximo');
const btnPescar = document.getElementById('btn-pescar'); 
const painelContexto = document.getElementById('painel-contexto'); 
const btnBuscaGlobal = document.getElementById('btn-busca-global'); 
const painelReview = document.getElementById('painel-review'); 

// Elementos da Tabela Pescador
const tabelaPescador = document.getElementById('tabela-pescador');
const btnCopiarTabelaPescador = document.getElementById('btn-copiar-tabela-pescador');
const btnLimparTabelaPescador = document.getElementById('btn-limpar-tabela-pescador');
const btnAddLinhaPescador = document.getElementById('btn-add-linha-pescador');
const btnAddColunaPescador = document.getElementById('btn-add-coluna-pescador');

// Variáveis de estado
let arquivosProcessados = {}; 
let arquivoAtivoId = null; 
let textoOriginalSemHTML = ""; 
let textoSelecionadoManual = ''; 
let resultadosBusca = []; 
let indiceBuscaAtual = -1; 

// --- 0. LÓGICA DE SALVAMENTO (LOCALSTORAGE) ---

function salvarTabelaManual() {
    const data = {
        head: tabelaDadosManual.querySelector('thead').innerHTML,
        body: tabelaDadosManual.querySelector('tbody').innerHTML
    };
    localStorage.setItem('tabelaManualData', JSON.stringify(data));
}
function salvarTabelaPescador() {
    const data = {
        head: tabelaPescador.querySelector('thead').innerHTML,
        body: tabelaPescador.querySelector('tbody').innerHTML
    };
    localStorage.setItem('tabelaPescadorData', JSON.stringify(data));
}
function carregarTabelasSalvas() {
    const dataManual = JSON.parse(localStorage.getItem('tabelaManualData'));
    if (dataManual) {
        tabelaDadosManual.querySelector('thead').innerHTML = dataManual.head;
        tabelaDadosManual.querySelector('tbody').innerHTML = dataManual.body;
    }
    const dataPescador = JSON.parse(localStorage.getItem('tabelaPescadorData'));
    if (dataPescador) {
        tabelaPescador.querySelector('thead').innerHTML = dataPescador.head;
        tabelaPescador.querySelector('tbody').innerHTML = dataPescador.body;
    }
}

// Roda o carregamento IMEDIATAMENTE
// Isso agora funciona porque o script está no fim do HTML
carregarTabelasSalvas();


// --- 1. LÓGICA DE UPLOAD E PROCESSAMENTO OCR ---
// (Bug '2d' CORRIGIDO)

pdfInput.addEventListener('change', async (event) => {
    const files = event.target.files;
    if (files.length === 0) return;
    if (files.length > 50) {
        alert("Você pode carregar no máximo 50 arquivos por vez.");
        return;
    }
    const psmMode = document.getElementById('psm-select').value;
    statusDiv.textContent = `Carregando ${files.length} arquivo(s) com modo PSM ${psmMode}...`;

    for (const file of files) {
        const fileId = `file-${Date.now()}-${Math.random()}`;
        arquivosProcessados[fileId] = {
            nome: file.name,
            texto: '',
            status: 'processando'
        };
        adicionarArquivoNaLista(fileId);
        processarArquivoPDF(file, fileId, psmMode);
    }
    statusDiv.textContent = `Processamento iniciado para ${files.length} arquivo(s).`;
});

async function processarArquivoPDF(file, fileId, psmMode) {
    try {
        const fileReader = new FileReader();
        fileReader.onload = async (e) => {
            const typedarray = new Uint8Array(e.target.result);
            const pdf = await pdfjsLib.getDocument(typedarray).promise;
            let textoCompleto = '';
            
            for (let i = 1; i <= pdf.numPages; i++) {
                atualizarStatusArquivo(fileId, `Processando pág. ${i}/${pdf.numPages}`, false, false);
                const page = await pdf.getPage(i);
                const viewport = page.getViewport({ scale: 3.0 }); 
                const canvas = document.createElement('canvas');
                
                // CORREÇÃO DO BUG DE CARREGAMENTO
                const context = canvas.getContext('2d'); 
                
                canvas.height = viewport.height;
                canvas.width = viewport.width;
                await page.render({ canvasContext: context, viewport: viewport }).promise;
                
                const { data: { text } } = await Tesseract.recognize(canvas, 'por', { 
                    logger: m => console.log(m),
                    tessedit_pageseg_mode: psmMode 
                });
                textoCompleto += text + '\n\n';
            }
            
            arquivosProcessados[fileId].texto = textoCompleto;
            arquivosProcessados[fileId].status = 'concluido';
            atualizarStatusArquivo(fileId, 'Concluído', true, false); 
        };
        fileReader.readAsArrayBuffer(file);
    } catch (error) {
        console.error(`Erro ao processar ${file.name}:`, error);
        arquivosProcessados[fileId].status = 'erro';
        atualizarStatusArquivo(fileId, 'Erro', false, true); 
    }
}

// --- 2. GERENCIAMENTO DA INTERFACE (UI) ---
// (ATUALIZADO COM LÓGICA DA PISTA)

btnLimparLista.addEventListener('click', () => {
    if (confirm("Tem certeza que deseja limpar TODOS os arquivos da lista?")) {
        arquivosProcessados = {};
        listaArquivosUl.innerHTML = '';
        arquivoAtivoId = null;
        nomeArquivoAtivoDiv.textContent = 'Selecione um arquivo para ver o texto.';
        textoExtraidoDiv.innerHTML = '<p class="placeholder">O texto do documento selecionado aparecerá aqui...</p>';
        statusDiv.textContent = "Nenhum arquivo selecionado.";
        pdfInput.value = null; 
        limparDestaques(); 
        painelReview.innerHTML = ''; 
        pistaCorrida.innerHTML = '';
    }
});

function adicionarArquivoNaLista(fileId) {
    const arquivo = arquivosProcessados[fileId];
    
    // 1. Adiciona à lista UL
    const li = document.createElement('li');
    li.dataset.fileId = fileId;
    li.innerHTML = `
        <span class="nome-arquivo">
            <span class="icon-status">🔄</span>
            ${arquivo.nome}
        </span>
        <span class="status-ocr processando">Pendente</span>
    `;
    li.addEventListener('click', () => exibirTextoDoArquivo(fileId));
    listaArquivosUl.appendChild(li);

    // 2. Lógica da Pista de Corrida (Adiciona o Boneco)
    const boneco = document.createElement('div');
    boneco.className = 'boneco-pdf processando';
    boneco.dataset.fileId = fileId; 
    boneco.title = `[${arquivo.nome}] Clique para marcar como 'Feito' e mover para a Chegada`;
    
    const icone = document.createElement('div');
    icone.className = 'boneco-icone';
    icone.textContent = '🏃'; 
    
    const nome = document.createElement('div');
    nome.className = 'boneco-nome';
    nome.textContent = arquivo.nome;
    
    boneco.appendChild(icone);
    boneco.appendChild(nome);

    boneco.addEventListener('click', () => {
        boneco.classList.add('correndo');
    });
    
    const numBonecos = pistaCorrida.children.length;
    boneco.style.top = (numBonecos * 50) + 'px'; 
    
    pistaCorrida.appendChild(boneco);
}

function atualizarStatusArquivo(fileId, mensagem, concluido = false, erro = false) {
    // 1. Atualiza a lista UL
    const li = listaArquivosUl.querySelector(`[data-file-id="${fileId}"]`);
    if (li) {
        const statusSpan = li.querySelector('.status-ocr');
        const iconSpan = li.querySelector('.icon-status'); 
        statusSpan.textContent = mensagem;

        if (concluido) {
            statusSpan.classList.remove('processando');
            statusSpan.classList.add('concluido');
            iconSpan.textContent = '😊'; 
        } else if (erro) {
            statusSpan.classList.remove('processando');
            statusSpan.classList.add('erro');
            iconSpan.textContent = '❌'; 
        } else {
            iconSpan.textContent = '🔄';
        }
    }
    
    // 2. Atualiza o Boneco
    const boneco = document.querySelector(`.boneco-pdf[data-file-id="${fileId}"]`);
    if (boneco) {
        const icone = boneco.querySelector('.boneco-icone');
        
        if (concluido) {
            boneco.classList.remove('processando');
            boneco.classList.add('concluido');
            icone.textContent = '😊'; // Sorri (pronto)
        } else if (erro) {
            boneco.classList.remove('processando');
            boneco.classList.add('erro');
            icone.textContent = '😫'; // Triste (erro)
        } else {
            boneco.classList.add('processando');
            icone.textContent = '🏃'; // Correndo (processando)
        }
    }
}

function exibirTextoDoArquivo(fileId) {
    arquivoAtivoId = fileId; 
    const arquivo = arquivosProcessados[fileId];
    document.querySelectorAll('#lista-arquivos li').forEach(item => item.classList.remove('active'));
    listaArquivosUl.querySelector(`[data-file-id="${fileId}"]`).classList.add('active');
    
    nomeArquivoAtivoDiv.textContent = arquivo.nome;
    if (arquivo.status === 'concluido') {
        textoExtraidoDiv.textContent = arquivo.texto;
        textoOriginalSemHTML = arquivo.texto; 
    } else if (arquivo.status === 'processando') {
        textoExtraidoDiv.innerHTML = `<p class="placeholder">O arquivo ainda está sendo processado...</p>`;
        textoOriginalSemHTML = "";
    } else {
        textoExtraidoDiv.innerHTML = `<p class="placeholder">Ocorreu um erro ao processar este arquivo.</p>`;
        textoOriginalSemHTML = "";
    }
    limparDestaques(); 
    painelReview.innerHTML = ''; 
}

filtroArquivosInput.addEventListener('keyup', () => {
    const filtro = filtroArquivosInput.value.toLowerCase();
    document.querySelectorAll('#lista-arquivos li').forEach(li => {
        const nomeArquivo = li.querySelector('.nome-arquivo').textContent.toLowerCase();
        li.style.display = nomeArquivo.includes(filtro) ? 'flex' : 'none';
    });
});

// --- 3. LÓGICA DA TABELA MANUAL ---
// (Intocada, funciona como pedido)

// 1. Armazena o texto selecionado (para a Tabela Manual)
textoExtraidoDiv.addEventListener('mouseup', () => {
    const selecao = window.getSelection().toString().trim();
    const highlight = textoExtraidoDiv.querySelector('.highlight-pesca');
    if ((!highlight || highlight.textContent !== selecao) && selecao) {
        textoSelecionadoManual = selecao;
    }
});

// 2. Funcionalidade "Selecionar e Colar"
tabelaDadosManual.addEventListener('click', (event) => {
    const cell = event.target;
    if (cell.tagName === 'TD' && cell.isContentEditable && textoSelecionadoManual) {
        cell.textContent = textoSelecionadoManual;
        textoSelecionadoManual = ''; 
        window.getSelection().removeAllRanges(); 
        salvarTabelaManual(); // Salva
    }
});

// (Botões da Tabela Manual - Sem Mudança, mas com salvamento)
btnLimparTabelaManual.addEventListener('click', () => {
    if (confirm("Limpar todos os dados da TABELA MANUAL?")) {
        tabelaDadosManual.querySelectorAll('td').forEach(cell => { cell.textContent = ''; });
        salvarTabelaManual();
    }
});
btnCopiarTabelaManual.addEventListener('click', () => {
    let csvContent = '';
    tabelaDadosManual.querySelectorAll('tr').forEach(row => {
        const cols = row.querySelectorAll('th, td');
        const rowData = Array.from(cols).map(col => `"${col.textContent.replace(/"/g, '""')}"`).join(',');
        csvContent += rowData + '\r\n';
    });
    navigator.clipboard.writeText(csvContent).then(() => alert("Tabela MANUAL copiada (CSV)!"));
});
btnAddLinhaManual.addEventListener('click', () => {
    const tbody = tabelaDadosManual.querySelector('tbody');
    const novaLinha = tbody.insertRow(); 
    const numColunas = tabelaDadosManual.querySelector('thead tr').childElementCount;
    for(let i = 0; i < numColunas; i++) {
        novaLinha.insertCell().contentEditable = "true";
    }
    salvarTabelaManual();
});
btnAddColunaManual.addEventListener('click', () => {
    const theadRow = tabelaDadosManual.querySelector('thead tr');
    const novoTh = document.createElement('th');
    novoTh.contentEditable = "true";
    novoTh.textContent = "Nova Coluna";
    theadRow.appendChild(novoTh);
    tabelaDadosManual.querySelectorAll('tbody tr').forEach(row => {
        row.insertCell().contentEditable = "true";
    });
    salvarTabelaManual();
});
tabelaDadosManual.addEventListener('input', salvarTabelaManual); // Salva ao editar


// --- 4. LÓGICA DA BUSCA INTELIGENTE (PESCADOR) ---
// (Intocada)

// Limpa todos os destaques amarelos
function limparDestaques() {
    textoExtraidoDiv.innerHTML = textoOriginalSemHTML.replace(/\n/g, '<br>'); // Restaura o texto original
    painelContexto.textContent = 'Resultado da busca no arquivo ativo...'; // Limpa o painelzinho
    resultadosBusca = [];
    indiceBuscaAtual = -1;
}

// Destaca o resultado atual E ATUALIZA O PAINELZINHO
function destacarResultado(scroll = false) { 
    if (indiceBuscaAtual < 0 || indiceBuscaAtual >= resultadosBusca.length) return;

    const match = resultadosBusca[indiceBuscaAtual];
    
    const antes = textoOriginalSemHTML.substring(0, match.index);
    const destacado = textoOriginalSemHTML.substring(match.index, match.index + match.valor.length);
    const depois = textoOriginalSemHTML.substring(match.index + match.valor.length);

    textoExtraidoDiv.innerHTML = 
        `${antes.replace(/\n/g, '<br>')}` +
        `<span class="highlight-pesca">${destacado.replace(/\n/g, '<br>')}</span>` +
        `${depois.replace(/\n/g, '<br>')}`;
    
    painelContexto.innerHTML = `<strong>${match.etiqueta}:</strong> ${match.valor}`;
    
    if (scroll) {
        const highlight = textoExtraidoDiv.querySelector('.highlight-pesca');
        if (highlight) {
            highlight.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }
}

// Botão "Buscar ❯" (Inicia a Busca Inteligente)
btnBuscaProximo.addEventListener('click', () => {
    const termoBusca = buscaInput.value.trim();
    if (termoBusca === '') {
        alert("Digite uma etiqueta (ex: Nome) para buscar.");
        return;
    }
    
    painelReview.innerHTML = '';

    if (termoBusca.toLowerCase() !== (resultadosBusca[0]?.etiqueta.toLowerCase() || '')) {
        limparDestaques();
        
        // CORREÇÃO DAS SETAS: O ":?" torna os dois-pontos OPCIONAIS
        const regex = new RegExp(termoBusca + "\\s*:?\\s*(.*)", "ig");
        let match;
        
        while ((match = regex.exec(textoOriginalSemHTML)) !== null) {
            let valor = match[1].split('\n')[0].trim();
            if (valor) {
                resultadosBusca.push({
                    etiqueta: termoBusca,
                    valor: valor, 
                    index: match.index + match[0].lastIndexOf(match[1]) 
                });
            }
        }
        
        if (resultadosBusca.length === 0) {
            alert("Nenhum resultado encontrado para a etiqueta: " + termoBusca);
            return;
        }
        indiceBuscaAtual = 0; 
    } else {
        indiceBuscaAtual = (indiceBuscaAtual + 1) % resultadosBusca.length; 
    }
    
    // CORREÇÃO "NÃO PULAR": false = não rolar a tela
    destacarResultado(false); 
});

// Botão "❮ Anterior"
btnBuscaAnterior.addEventListener('click', () => {
    if (resultadosBusca.length === 0) {
        alert("Faça uma busca primeiro.");
        return;
    }
    
    indiceBuscaAtual--;
    if (indiceBuscaAtual < 0) {
        indiceBuscaAtual = resultadosBusca.length - 1; 
    }
    
    // CORREÇÃO "NÃO PULAR": false = não rolar a tela
    destacarResultado(false);
});

// ================================================================
// FUNÇÃO PESCAR (Centralizada e Corrigida)
// ================================================================
function funcaoPescar(etiqueta, valorPescado) {
    const thead = tabelaPescador.querySelector('thead tr');
    let colunaAlvoIndex = -1;

    // 1. Procura se a coluna (etiqueta) já existe
    thead.querySelectorAll('th').forEach((th, index) => {
        if (th.textContent.trim().toLowerCase() === etiqueta.trim().toLowerCase()) {
            colunaAlvoIndex = index;
        }
    });

    // 2. Se a coluna não existe, cria ela
    if (colunaAlvoIndex === -1) {
        const novoTh = document.createElement('th');
        novoTh.contentEditable = "true";
        novoTh.textContent = etiqueta; 
        thead.appendChild(novoTh);
        colunaAlvoIndex = thead.children.length - 1; 

        tabelaPescador.querySelectorAll('tbody tr').forEach(row => {
            row.insertCell().contentEditable = "true";
        });
    }

    // 3. Acha a primeira linha com célula vazia NESSA coluna
    let celulaAlvo = null;
    let linhas = tabelaPescador.querySelectorAll('tbody tr');
    
    for (const row of linhas) {
        if(row.children.length > colunaAlvoIndex) {
            const celula = row.children[colunaAlvoIndex];
            if (celula && celula.textContent.trim() === '') {
                celulaAlvo = celula;
                break;
            }
        }
    }

    // 4. Se não achou linha com célula vazia, cria uma nova linha
    if (!celulaAlvo) {
        const novaLinha = tabelaPescador.querySelector('tbody').insertRow();
        const numColunas = thead.children.length;
        for (let i = 0; i < numColunas; i++) {
            const novaCelula = novaLinha.insertCell();
            novaCelula.contentEditable = "true";
            if (i === colunaAlvoIndex) {
                celulaAlvo = novaCelula; 
            }
        }
    }

    // 5. Coloca o valor e faz a animação
    celulaAlvo.textContent = valorPescado;
    
    celulaAlvo.scrollIntoView({ behavior: 'smooth', block: 'center' });
    celulaAlvo.classList.add('celula-pescada');
    setTimeout(() => {
        celulaAlvo.classList.remove('celula-pescada');
    }, 800);
    
    // Salva a Tabela Pescador
    salvarTabelaPescador();
}


// Botão "🐟 Pescar"
btnPescar.addEventListener('click', () => {
    let textoPescado = '';
    let etiqueta = 'Valor Pescado'; // Nome genérico

    const itemRevisao = painelReview.querySelector('.item-review.selecionado');
    if(itemRevisao) {
        textoPescado = itemRevisao.dataset.valor;
        etiqueta = itemRevisao.dataset.etiqueta; 
        itemRevisao.classList.remove('selecionado');
    } 
    else if (resultadosBusca.length > 0 && indiceBuscaAtual > -1) {
        textoPescado = resultadosBusca[indiceBuscaAtual].valor;
        etiqueta = resultadosBusca[indiceBuscaAtual].etiqueta;
    } 
    else {
        textoPescado = window.getSelection().toString().trim();
    }

    if (textoPescado === '') {
        alert("Nenhum valor destacado ou selecionado para 'Pescar'.");
        return;
    }
    
    funcaoPescar(etiqueta, textoPescado);
    window.getSelection().removeAllRanges();
});


// Botão "Buscar em TODOS os PDFs"
btnBuscaGlobal.addEventListener('click', () => {
    const termoBusca = buscaInput.value.trim();
    if (termoBusca === '') {
        alert("Digite uma etiqueta (ex: Nome) para buscar em todos os PDFs.");
        return;
    }

    if (!confirm(`Isso irá buscar "${termoBusca}" em TODOS os ${Object.keys(arquivosProcessados).length} PDFs carregados e listá-los no "Painel de Revisão". Deseja continuar?`)) {
        return;
    }
    
    limparDestaques();
    painelReview.innerHTML = '';
    let totalEncontrado = 0;
    
    for (const fileId in arquivosProcessados) {
        const arquivo = arquivosProcessados[fileId];
        if (arquivo.status !== 'concluido') continue; 

        const textoDoArquivo = arquivo.texto;
        const regex = new RegExp(termoBusca + "\\s*:?\\s*(.*)", "ig");
        let match;

        while ((match = regex.exec(textoDoArquivo)) !== null) {
            let valor = match[1].split('\n')[0].trim();
            if (valor) {
                const li = document.createElement('li');
                li.className = 'item-review';
                li.dataset.valor = valor; 
                li.dataset.etiqueta = termoBusca; 
                li.innerHTML = `<strong>${arquivo.nome}:</strong> ${valor}`;
                painelReview.appendChild(li);
                
                totalEncontrado++;
            }
        }
    }
    
    if(totalEncontrado > 0) {
        alert(`Busca global concluída! ${totalEncontrado} resultados estão no "Painel de Revisão". Clique em um item e depois em "Pescar".`);
    } else {
        alert(`Busca global concluída. Nenhum resultado encontrado para a etiqueta: ${termoBusca}`);
    }
});

// Lógica para selecionar item no Painel de Revisão
painelReview.addEventListener('click', (event) => {
    const targetLi = event.target.closest('li');
    if (!targetLi) return;
    
    limparDestaques();
    painelReview.querySelectorAll('li').forEach(li => li.classList.remove('selecionado'));
    targetLi.classList.add('selecionado');
    
    painelContexto.innerHTML = targetLi.innerHTML;
});


// (Botões da Tabela Pescador)
btnLimparTabelaPescador.addEventListener('click', () => {
    if (confirm("Limpar todos os dados e colunas da TABELA PESCADOR?")) {
        tabelaPescador.querySelector('thead').innerHTML = '<tr></tr>';
        tabelaPescador.querySelector('tbody').innerHTML = '';
        limparDestaques(); 
        painelReview.innerHTML = '';
        salvarTabelaPescador(); // Salva a limpeza
    }
});

btnCopiarTabelaPescador.addEventListener('click', () => {
    let csvContent = '';
    tabelaPescador.querySelectorAll('tr').forEach(row => {
        const cols = row.querySelectorAll('th, td');
        const rowData = Array.from(cols).map(col => `"${col.textContent.replace(/"/g, '""')}"`).join(',');
        csvContent += rowData + '\r\n';
    });
    navigator.clipboard.writeText(csvContent).then(() => alert("Tabela PESCADOR copiada (CSV)!"));
});

// Salva ao editar
tabelaPescador.addEventListener('input', salvarTabelaPescador);

// Adiciona linha/coluna na Tabela Pescador
btnAddLinhaPescador.addEventListener('click', () => {
    const tbody = tabelaPescador.querySelector('tbody');
    const novaLinha = tbody.insertRow(); 
    const numColunas = tabelaPescador.querySelector('thead tr').childElementCount;
    const colunas = (numColunas > 0) ? numColunas : 2; 
    for(let i = 0; i < colunas; i++) {
        novaLinha.insertCell().contentEditable = "true";
    }
    salvarTabelaPescador();
});

btnAddColunaPescador.addEventListener('click', () => {
    const theadRow = tabelaPescador.querySelector('thead tr');
    const novoTh = document.createElement('th');
    novoTh.contentEditable = "true";
    novoTh.textContent = "Nova Coluna";
    theadRow.appendChild(novoTh);
    tabelaPescador.querySelectorAll('tbody tr').forEach(row => {
        row.insertCell().contentEditable = "true";
    });
    salvarTabelaPescador();
});