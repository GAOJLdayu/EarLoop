# 语料许可（CC BY 4.0）

`web/data/corpus.json` 与 `web/data/corpus.js` 中的 1,500 句英语训练语料及其中文译文、
词汇解析、标签数据，采用 **Creative Commons Attribution 4.0 International（CC BY 4.0）** 授权。

你可以自由地复制、分发、改编、甚至商用，唯一义务是**署名**。建议署名格式：

> 语料来自「耳循 EarLoop · 一句听十分钟」（https://github.com/GAOJLdayu/EarLoop），
> 按 CC BY 4.0 授权使用。

许可全文：https://creativecommons.org/licenses/by/4.0/legalcode

---

## 关于语料的来源说明（重要）

这 1,500 句是**为听说训练重新撰写的当代美式英语短句**，不是任何教材的原文摘录。
语料内每条记录的 `source` 字段（`nce-modern` / `school-modern` / `native-real`）
只表示**编写时的语感参照**：

- `nce-modern`：参照经典教材的句型难度，用当代职场/生活场景重写；
- `school-modern`：参照中学英语常见句型，重写为自然口语；
- `native-real`：参照真实生活对话的用词与语气自写。

**发布者须知**：如果你所在司法辖区对"改写作品"的独创性判定较严，或你计划商用分发，
建议再自行做一次原创性复核；本仓库不对与任何第三方教材的相似性承担责任。
如果你不希望承担这个不确定性，最稳妥的做法是把语料换成完全原创的新句子，
按 `corpus.json` 现有字段结构（`id / level / en / zh / domain / scenario / speech /
grammar / source / chunks / tip / note / words`）重写一份即可，前端与合成脚本都不需要改。

## 标签词表

| 维度 | 取值 |
| :--- | :--- |
| 难度层级 | `L1` 初中 / `L2` 高中 / `L3` 大学 / `L4` 出国 |
| 领域 domain | daily-life, food-dining, travel-commute, work-career, tech-digital, shopping-money, health-fitness, social-emotion, housing-admin, culture-media |
| 场景 scenario | small-talk, ordering-service, meeting-call, problem-solving, storytelling, decision-debate, emergency-urgent |
| 语音现象 speech | linking（连读）, reduction（弱读）, flap-t（闪音）, elision（吞音）, assimilation（同化）, intonation（语调） |
| 语法 grammar | tag-question（反意疑问）, subjunctive（虚拟）, modal-perfect（情态完成）, past-perfect（过去完成）, passive-voice（被动）, emphasis-inversion（强调倒装）, clause-adverbial（时间条件让步从句）, comparative（比较级）, nonfinite-gerund（非谓语动名词）, modal（情态动词）, tense-progressive（进行时）, tense-future（将来时）, tense-past（一般过去时）, tense-present（一般现在时） |
| 来源参照 source | nce-modern, school-modern, native-real |
