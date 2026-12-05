<script setup>
import {useBayTheme} from '../lib/bay-theme.js'
useBayTheme()
import { nextTick, ref } from 'vue';
import Ranking from './Ranking.vue';
import { api } from '../api.js';

const question = ref((new URLSearchParams(location.hash.slice(1)).get('q') || '').slice(0, 400));
const synthesis = ref(false);
const mode = ref('auto');
const busy = ref(false);
const turns = ref([]);
const composer = ref(null);
const samples = [
  'IANG 应届毕业生要先拿到 offer 吗？',
  '在香港工作、住深圳，如何核对跨境报税？',
  '深港跨境通勤需要预留多少时间？'
];
const grades = { A: 'A · 政府来源', B: 'B · 其他网页', C: 'C · 社区来源', D: 'D · 可能存在商业利益', mock: '虚构样例' };
const comparisonKinds = { conflict: '可能存在分歧', conditional: '适用条件不同', unclear: '条件待核对' };
const statuses = { ok: '已返回', empty: '无结果', failed: '失败', skipped: '未调用' };
let nextId = 0;

function cite(turn, evidenceId) {
  return '#' + turn.id + '-' + evidenceId;
}

function evidenceLabel(turn, evidenceId) {
  const index = turn.result.evidence.findIndex(item => item.id === evidenceId);
  return '来源 ' + (index + 1);
}

function choose(value) {
  question.value = value;
  composer.value?.focus();
}

async function submit() {
  const text = question.value.trim();
  if (!text || busy.value) return;
  const previousQuestion = turns.value.findLast(turn => turn.result)?.context;
  const request = { question: text, previousQuestion, mode: mode.value, synthesis: synthesis.value };
  const turn = ref({ id: 'turn-' + ++nextId, question: text, synthesis: synthesis.value });
  turns.value.push(turn.value);
  question.value = '';
  busy.value = true;
  try {
    const result = await api('/api/knowledge/explore', request);
    turn.value.result = result;
    turn.value.context = (result.plan.contextual ? previousQuestion + ' ' + text : text).slice(-400);
  } catch (error) {
    turn.value.error = error.message;
    question.value ||= text;
  } finally {
    busy.value = false;
    await nextTick();
    composer.value?.focus();
  }
}
</script>

<template>
  <header class="site-header">
    <a class="brand" href="/">LifeBridge <strong>AI</strong></a>
    <a href="/">返回职业顾问首页</a>
  </header>
  <main>
    <section class="intro">
      <h1>知识探索</h1>
      <p>同一个问题，把各方说法放在一起比，按相关程度、时间和赞同数挑出值得细看的回答。</p>
      <div class="examples" aria-label="示例问题">
        <button v-for="sample in samples" :key="sample" type="button" @click="choose(sample)">{{ sample }}</button>
      </div>
    </section>

    <form @submit.prevent="submit" class="composer" :aria-busy="busy">
      <label for="question">检索问题</label>
      <textarea id="question" ref="composer" v-model="question" maxlength="400" rows="3" required
        placeholder="例如：那非应届呢？" aria-describedby="privacy"></textarea>
      <label><input type="checkbox" v-model="synthesis" :disabled="busy"> 顺便让 AI 写一段带出处的总结</label>
      <div class="actions">
        <label for="mode">检索模式</label>
        <select id="mode" v-model="mode" :disabled="busy">
          <option value="auto">自动</option>
          <option value="mock">离线演示</option>
          <option value="live">实时检索</option>
        </select>
        <button type="submit" class="submit" :disabled="busy || !question.trim()">检索证据</button>
      </div>
      <p id="privacy">实时模式要先登录，会把你的问题、上一问和搜到的片段发给知乎，别填个人隐私。<a href="/">登录或创建账号</a>；没登录也可以先试离线演示。</p>
    </form>

    <section aria-label="检索记录" class="thread">
      <article v-for="turn in turns" :key="turn.id" class="turn">
        <h2>{{ turn.question }}</h2>
        <p v-if="turn.error" role="alert" class="warning">{{ turn.error }}</p>
        <template v-else-if="turn.result">
          <p class="mode" :class="{ offline: turn.result.mode === 'mock' }">
            {{ turn.result.mode === 'mock' ? '离线演示 · 虚构样例' : turn.result.answer.method === 'zhida' ? '实时检索 · 知乎直答综合回答' : (turn.synthesis ? '实时检索 · 摘要摘录' : '实时检索') }}
            <span v-if="turn.result.partial"> · 部分检索失败</span>
          </p>
          <Ranking :items="turn.result.evidence" :turn-id="turn.id" />
          <template v-if="turn.synthesis">
          <p v-if="turn.result.answer.notice" class="warning">{{ turn.result.answer.notice }}</p>
          <p v-if="turn.result.answer.text">{{ turn.result.answer.text }}</p>
          <ol v-if="turn.result.answer.method === 'zhida'" class="claims">
            <li v-for="(claim, index) in turn.result.answer.claims" :key="index">
              <p>{{ claim.text }}
                <a v-for="id in new Set(claim.citations.map(c => c.evidenceId))" :key="id"
                  :href="cite(turn, id)">{{ evidenceLabel(turn, id) }} </a>
              </p>
              <details>
                <summary>看引用的原句（能不能支持结论，还得自己判断）</summary><p class="source-meta">{{claim.verification||'搜到的摘录 · 待核实'}}</p>
                <ul><li v-for="(citation, i) in claim.citations" :key="i">
                  {{ citation.quote }} <a :href="cite(turn, citation.evidenceId)">{{ evidenceLabel(turn, citation.evidenceId) }}</a>
                </li></ul>
              </details>
            </li>
          </ol>
          <ul v-if="turn.result.answer.excerpts.length" class="excerpts">
            <li v-for="excerpt in turn.result.answer.excerpts" :key="excerpt.evidenceId">
              {{ excerpt.text }}
              <a :href="cite(turn, excerpt.evidenceId)">{{ evidenceLabel(turn, excerpt.evidenceId) }}</a>
            </li>
          </ul>

          </template>
          <details>
            <summary>这次是怎么搜的</summary>
            <dl class="plan">
              <dt>知乎 · {{ statuses[turn.result.providers.zhihu.status] }}（{{ turn.result.providers.zhihu.count }}）</dt>
              <dd>{{ turn.result.plan.queries.zhihu }}</dd>
              <dt>全网 · {{ statuses[turn.result.providers.global.status] }}（{{ turn.result.providers.global.count }}）</dt>
              <dd>{{ turn.result.plan.queries.global }}</dd>
              <dd v-if="turn.result.plan.globalFilter">{{ turn.result.plan.globalFilter }}</dd>
              <dd v-if="turn.result.plan.contextual">这次带上了上一问的部分关键词。</dd>
            </dl>
          </details>

          <section class="review">
            <h3>说法不一致、要核对的地方</h3>
            <ul class="warnings"><li v-for="warning in turn.result.warnings" :key="warning">{{ warning }}</li></ul>
            <details v-for="(comparison, i) in turn.result.comparisons" :key="i">
              <summary>{{ comparisonKinds[comparison.kind] }}</summary>
              <p>{{ comparison.reason }}</p>
              <ul class="excerpts">
                <li v-for="excerpt in comparison.excerpts" :key="excerpt.evidenceId + excerpt.text">
                  {{ excerpt.text }}
                  <a :href="cite(turn, excerpt.evidenceId)">{{ evidenceLabel(turn, excerpt.evidenceId) }}</a>
                </li>
              </ul>
            </details>
          </section>

          <section v-if="turn.result.evidence.length">
            <h3>来源（{{ turn.result.evidence.length }}）</h3>
            <ol class="sources">
              <li v-for="(source, index) in turn.result.evidence" :id="turn.id + '-' + source.id" :key="source.id">
                <p class="source-meta">来源 {{ index + 1 }} · {{ grades[source.grade] }} · {{ source.origins.join(' / ') }}</p>
                <a v-if="source.url" :href="source.url" rel="noopener noreferrer" target="_blank">{{ source.title }}</a>
                <strong v-else>{{ source.title }}</strong>
                <p class="source-meta">{{ source.author || '作者未知' }} · {{ source.date || '日期未知' }}</p>
                <details>
                  <summary>摘要和排序理由</summary>
                  <p>{{ source.snippet || '该来源未提供摘要。' }}</p>
                  <p>总分 {{ source.ranking.total }} · 相关性 {{ source.ranking.relevance }} · 出处与元数据 {{ source.ranking.quality }}</p>
                  <p>匹配词 {{ source.ranking.hits.join('、') || '无' }} · 标题匹配 {{ source.ranking.titleHits.join('、') || '无' }}</p>
                </details>
              </li>
            </ol>
          </section>
        </template>
        <p v-else role="status">正在搜资料……</p>
      </article>
    </section>


  </main>
</template>
