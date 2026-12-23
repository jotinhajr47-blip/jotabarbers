console.log('script carregou');

// ===== Conexão com o banco (Supabase) =====
const banco = window.supabase.createClient(
  'https://yqgiwfqeaxczgdigivqn.supabase.co',
  'sb_publishable_3MQv1_x29GdZJTZXhkyzYA_lMLLKmPm'
);

// ===== Elementos da página =====
const botoes = document.querySelectorAll('.btn-agendar');
const painel = document.querySelector('#agenda-painel');
const titulo = document.querySelector('#agenda-titulo');
const campoDia = document.querySelector('#campo-dia');
const diaEscolhido = document.querySelector('#dia-escolhido');
const btnEnviar = document.querySelector('#btn-enviar');
const aviso = document.querySelector('#aviso');
const btnInicio = document.querySelector('#btn-inicio');
let areaHorarios = document.querySelector('#horarios');

// Se a div dos horários não estiver no HTML, cria aqui
if (!areaHorarios) {
  areaHorarios = document.createElement('div');
  areaHorarios.id = 'horarios';
  painel.appendChild(areaHorarios);
}

// Número da barbearia: 55 + DDD + telefone (troque pelo seu pra testar)
const telefone = '5585989295313';

const horarios = ['09:00', '10:00', '11:00', '12:00', '13:00',
                  '14:00', '15:00', '16:00', '17:00', '18:00'];

// Bloqueia datas passadas
campoDia.min = new Date().toLocaleDateString('en-CA');

// ===== Botão "Agendar" (abre e fecha) =====
botoes.forEach(function (botao) {
  botao.addEventListener('click', function () {
    // o painel já está aberto neste card?
    const jaAberto = !painel.hidden && painel.parentElement === botao.parentElement;

    // volta todos os botões ao texto normal
    botoes.forEach(function (b) { b.textContent = 'Agendar'; });

    // começa do zero
    campoDia.value = '';
    diaEscolhido.textContent = '';
    areaHorarios.innerHTML = '';
    btnEnviar.hidden = true;

    if (jaAberto) {
      painel.hidden = true;   // fecha e o card volta ao normal
      return;
    }

    titulo.textContent = 'Agendar: ' + botao.dataset.servico;
    botao.parentElement.appendChild(painel);
    painel.hidden = false;
    botao.textContent = 'Fechar';
  });
});

// ===== Escolha do dia =====
campoDia.addEventListener('change', mostrarHorarios);

async function mostrarHorarios() {
  btnEnviar.hidden = true;
  console.log('dia escolhido:', campoDia.value);
  areaHorarios.innerHTML = '';
  diaEscolhido.textContent = '';
  if (campoDia.value === '') return;

  const diaSemana = new Date(campoDia.value + 'T00:00').getDay();

  if (diaSemana === 0 || diaSemana === 1) { // domingo ou segunda
    diaEscolhido.textContent = 'Abrimos de terça a sábado.';
    return;
  }

  // busca no banco os horários já reservados nesse dia
  const dia = campoDia.value;
  diaEscolhido.textContent = 'Carregando horários...';

  const resposta = await banco.from('agendamentos').select('hora').eq('dia', dia);
  if (dia !== campoDia.value) return; // a data mudou enquanto carregava

  if (resposta.error) {
    console.log(resposta.error);
    diaEscolhido.textContent = 'Erro ao carregar os horários.';
    return;
  }

  const ocupados = resposta.data.map(function (item) { return item.hora; });
  areaHorarios.innerHTML = '';

  const dataBR = campoDia.value.split('-').reverse().join('/');
  diaEscolhido.textContent = 'Horários de ' + dataBR + ':';

  horarios.forEach(function (hora) {
    if (ocupados.includes(hora)) return; // já está reservado

    // pula horários que já passaram
    if (new Date(campoDia.value + 'T' + hora) <= new Date()) return;

    const botaoHora = document.createElement('button');
    botaoHora.type = 'button';
    botaoHora.className = 'btn-horario';
    botaoHora.textContent = hora;

    botaoHora.addEventListener('click', function () {
      const anterior = areaHorarios.querySelector('.selecionado');
      if (anterior) anterior.classList.remove('selecionado');
      botaoHora.classList.add('selecionado');
      diaEscolhido.textContent = 'Escolhido: ' + dataBR + ' às ' + hora;

      // Monta o link do WhatsApp com o pedido
      const mensagem = 'Olá! Quero agendar ' + titulo.textContent.replace('Agendar: ', '') +
                       ' no dia ' + dataBR + ' às ' + hora + '.';
      btnEnviar.href = 'https://wa.me/' + telefone + '?text=' + encodeURIComponent(mensagem);
      btnEnviar.hidden = false;

      // guarda a escolha para salvar no banco
      btnEnviar.dataset.dia = dia;
      btnEnviar.dataset.hora = hora;
    });

    areaHorarios.appendChild(botaoHora);
  });

  if (areaHorarios.children.length === 0) {
    diaEscolhido.textContent = 'Não há mais horários neste dia.';
  }
}

// ===== Confirmar: salva no banco e abre o WhatsApp =====
btnEnviar.addEventListener('click', async function (evento) {
  evento.preventDefault();                  // segura o link
  btnEnviar.style.pointerEvents = 'none';   // evita clique duplo
  const link = btnEnviar.href;

  // computador (tem mouse): abre a aba antes do await, pra não ser bloqueada
  const noPC = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const novaAba = noPC ? window.open('', '_blank') : null;

  const resposta = await banco.from('agendamentos').insert({
    dia: btnEnviar.dataset.dia,
    hora: btnEnviar.dataset.hora,
    servico: titulo.textContent.replace('Agendar: ', '')
  });

  btnEnviar.style.pointerEvents = '';

  if (resposta.error) {
    console.log(resposta.error);
    if (novaAba) novaAba.close();           // fecha a aba vazia
    await mostrarHorarios();                // atualiza a lista
    diaEscolhido.textContent = 'Não foi possível reservar. Tente outro horário.';
    return;
  }

  // fecha o painel e mostra o aviso
  painel.hidden = true;
  btnEnviar.hidden = true;
  botoes.forEach(function (b) { b.textContent = 'Agendar'; });
  aviso.hidden = false;

  if (novaAba) {
    novaAba.location.href = link;           // computador: nova aba
  } else {
    // celular: espera 2,5s pra pessoa ler o aviso
    setTimeout(function () { window.location.href = link; }, 2500);
  }
});

// ===== Aviso de sucesso: voltar ao início =====
btnInicio.addEventListener('click', function () {
  aviso.hidden = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
});