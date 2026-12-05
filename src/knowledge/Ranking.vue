<script setup>
import { computed, ref } from 'vue';
const props = defineProps({ items: Array, turnId: String, inlineSources: Boolean });
const citedCount = computed(() => props.items.filter(row => row.cited).length);
const scope = ref(props.inlineSources && citedCount.value ? 'cited' : 'all');
const scopedItems = computed(() => scope.value === 'cited' ? props.items.filter(row => row.cited) : props.items);
const sort = ref('综合');
const channel = ref('');
const selectedAuthor = ref('');
const highlightedOnly = ref(false);
const origins = computed(() => [...new Set(scopedItems.value.flatMap(row => row.origins))]);
const candidates = computed(() => scopedItems.value.filter(row =>
  (!channel.value || row.origins.includes(channel.value)) && (!highlightedOnly.value || row.highlighted)));
const authors = computed(() => {
  const groups = new Map();
  for (const row of candidates.value) {
    if (!row.isCommunity || !row.author) continue;
    const group = groups.get(row.author) || { name: row.author, count: 0, marked: 0, votes: null };
    group.count++;
    group.marked += Number(row.highlighted);
    if (row.votes !== null) group.votes = (group.votes ?? 0) + row.votes;
    groups.set(row.author, group);
  }
  return [...groups.values()].sort((a,b) => b.marked-a.marked || (b.votes ?? -1)-(a.votes ?? -1) || b.count-a.count || a.name.localeCompare(b.name));
});
const results = computed(() => {
  const rows = candidates.value.filter(row => !selectedAuthor.value || (row.isCommunity && row.author === selectedAuthor.value));
  const metric = row => {
    if (sort.value === '赞同数') return row.votes ?? -1;
    if (sort.value === '时间') return row.timestamp ?? -1;
    if (sort.value === '相关性') return row.ranking.relevance;
    return row.ranking.total;
  };
  return rows.sort((a,b) => metric(b)-metric(a));
});
</script>
<template>
  <section class="ranking">
    <h3>证据筛选与排序</h3>
    <p v-if="inlineSources && !citedCount && items.length">回答里没标出处编号，下面列出这次搜到的全部资料。</p>
    <div class="controls">
      <label v-if="inlineSources">来源范围
        <select aria-label="来源范围" v-model="scope" @change="channel = ''; selectedAuthor = ''">
          <option value="cited">正文已引用（{{ citedCount }}）</option>
          <option value="all">全部检索资料（{{ items.length }}）</option>
        </select>
      </label>
      <label>排序 <select aria-label="排序" v-model="sort"><option v-for="name in ['综合','相关性','时间','赞同数']" :key="name">{{ name }}</option></select></label>
      <label>检索渠道 <select aria-label="检索渠道" v-model="channel" @change="selectedAuthor = ''"><option value="">全部</option><option v-for="name in origins" :key="name">{{ name }}</option></select></label>
      <label><input type="checkbox" v-model="highlightedOnly" @change="selectedAuthor = ''"> 只看优质回答</label>
    </div>
    <details>
      <summary>本轮知乎作者排行（{{ authors.length }}）</summary>
      <p>先比优质回答数，再比总赞同数，最后比收录条数。同名作者算一个人，点名字只看他的内容。</p>
      <ol><li v-for="author in authors" :key="author.name">
        <button type="button" @click="selectedAuthor = author.name">{{ author.name }}</button>
        · 优质 {{ author.marked }} 条 · 赞同 {{ author.votes ?? '未知' }} · 共 {{ author.count }} 条
      </li></ol>
      <p v-if="!authors.length">当前结果没有署名的知乎来源。</p>
    </details>
    <p v-if="selectedAuthor">作者：{{ selectedAuthor }} <button type="button" @click="selectedAuthor = ''">清除作者筛选</button></p>
    <p aria-live="polite">显示 {{ results.length }} / {{ scopedItems.length }} 条</p>
    <ol class="rank-list">
      <li v-for="row in results" :key="row.id">
        <template v-if="inlineSources">
          <span>[{{ row.index }}] </span>
          <a v-if="row.url" :href="row.url" target="_blank" rel="noreferrer">{{ row.title }}</a>
          <span v-else>{{ row.title }}</span>
        </template>
        <a v-else :href="'#' + turnId + '-' + row.id">{{ row.title }}</a>
        <strong v-if="row.highlighted" class="quality">优质回答</strong>
        <p v-if="inlineSources">{{ row.cited ? '正文已引用' : '检索资料 · 未匹配正文编号' }} · {{ row.source }} · {{ row.sourceType }}</p>
        <p>{{ row.author || '作者未知' }} · {{ row.date || '时间未知' }} · {{ row.votes === null ? '赞同数未知' : row.votes + ' 赞同' }} · 相关性 {{ row.ranking.relevance }}</p>
        <details v-if="inlineSources && row.excerpt"><summary>查看引用摘要</summary><p>{{ row.excerpt }}</p></details>
      </li>
    </ol>
    <details><summary>排名和标记依据</summary>
      <p>综合排序看相关程度和来源。时间按最后编辑时间，没有就用发布时间。不知道时间或赞同数的排在最后。</p>
      <p>标成“优质”的知乎回答要满足：标题对得上关键词，有摘要、作者和日期，至少 10 个赞同，看起来不是广告。这只是帮你挑先看哪些。</p>
    </details>
  </section>
</template>
<style scoped>
.controls { display:flex; align-items:center; gap:.75rem; flex-wrap:wrap; margin:.8rem 0; }
.rank-list li { padding:.55rem 0; border-bottom:1px solid var(--border); }
.rank-list p { font-size:.9rem; margin:.2rem 0; }
.quality { margin-left:.5rem; color:var(--green); font-size:.85rem; }
</style>
