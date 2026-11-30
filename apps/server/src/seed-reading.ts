/** Muestras originales de Reading Parts 5–8 (textos breves, escritos para la app). */

export const READING_SAMPLES = [
  {
    part: "reading-5",
    title: "The lost art of doing nothing",
    text: `For most of my adult life I treated idleness as a moral failing. An empty afternoon was something to be filled, preferably with something I could later describe as productive. So when my doctor suggested, after a winter of poor sleep, that I spend twenty minutes a day doing absolutely nothing, I laughed. I assumed she meant meditation, which I had tried and abandoned twice. She did not. She meant sitting by a window and letting my mind wander wherever it pleased.

The first week was excruciating. My hand kept drifting towards my phone as if it had a will of its own, and every few minutes I would remember an email that, I was quite sure, could not wait. It always could. By the second week, something shifted. The urge to check things did not disappear, but it grew quieter, and in the space it left I began to notice small things: the way the light changed on the building opposite, the rhythm of a neighbour's footsteps on the stairs.

Researchers have a name for what was happening. When we stop concentrating on a task, a set of brain regions known as the default mode network becomes more active. Far from being idle, it seems to be busy sorting memories, rehearsing conversations and making unexpected connections. Several studies have linked it to creative insight, although scientists are careful to point out that the evidence is still patchy.

I am wary of turning doing nothing into yet another self-improvement project, which would rather defeat the point. Still, I have kept my twenty minutes. I sleep a little better, I am slightly less irritable, and on one memorable occasion the solution to a problem that had defeated me for weeks arrived, uninvited, while I was watching a pigeon.`,
    items: [
      {
        number: 31,
        question: "How did the writer react to the doctor's suggestion at first?",
        options: {
          A: "She was relieved that she would not have to try meditation again.",
          B: "She found the idea of it difficult to take seriously.",
          C: "She doubted that it would have any effect on her sleep.",
          D: "She was annoyed that her problem had not been understood.",
        },
        answer: "B",
        tags: ["opinion-attitude"],
        explanation: "‘I laughed’ shows she could not take the idea seriously; the text says nothing about relief or annoyance.",
      },
      {
        number: 32,
        question: "What does the writer suggest about the emails in the second paragraph?",
        options: {
          A: "They were less urgent than she believed at the time.",
          B: "They were the main reason she found the exercise hard.",
          C: "She dealt with them more efficiently as time went on.",
          D: "She stopped thinking about them by the second week.",
        },
        answer: "A",
        tags: ["inference"],
        explanation: "‘could not wait. It always could.’ implies the emails were never as urgent as she thought.",
      },
      {
        number: 33,
        question: "In the final paragraph, the writer expresses",
        options: {
          A: "regret that she did not discover the practice sooner.",
          B: "confidence that the practice will work for others.",
          C: "a reluctance to present the practice as a technique for self-improvement.",
          D: "surprise that the practice has had so little effect.",
        },
        answer: "C",
        tags: ["opinion-attitude"],
        explanation: "‘I am wary of turning doing nothing into yet another self-improvement project’ matches C.",
      },
    ],
  },
  {
    part: "reading-6",
    title: "Working from home: four views",
    sections: [
      {
        key: "A",
        title: "Hannah Ruiz, management consultant",
        text: "The shift to home working has exposed how much office time was spent performing busyness rather than doing anything useful. Productivity, measured honestly, has held up remarkably well. What has suffered is the informal learning that junior staff once absorbed simply by overhearing colleagues, and no amount of video calls has replaced it.",
      },
      {
        key: "B",
        title: "Tom Adeyemi, economist",
        text: "Claims that productivity has been unaffected rest on surveys in which employees assess their own performance, which is hardly a reliable method. My own view is that the gains in focus are real but modest. The bigger long-term question is what happens to city centres that were built around the daily commute.",
      },
      {
        key: "C",
        title: "Clara Meunier, psychologist",
        text: "People often describe home working as liberating, and for many it is. Yet the boundary between work and rest has become dangerously blurred. Younger employees in particular tell me they miss the casual mentoring of the office, the quick question asked in passing that saves an hour of confusion.",
      },
      {
        key: "D",
        title: "Raj Bhatt, company director",
        text: "We measured output carefully before and after the change, and found it unchanged in some teams and higher in others. I accept that newcomers learn more slowly at a distance, but that is a problem of design, not location: we now pair every new starter with an experienced colleague for their first three months.",
      },
    ],
    items: [
      { number: 37, question: "Which writer has a different view from the others about how productivity has been measured?", answer: "B", tags: ["opinion-attitude"], explanation: "B questions self-reported surveys; A and D accept that productivity held up or was measured carefully." },
      { number: 38, question: "Which writer shares C's opinion about the effect on younger staff?", answer: "A", tags: ["opinion-attitude"], explanation: "A, like C, says junior staff have lost the informal learning of the office." },
      { number: 39, question: "Which writer suggests a solution to a problem mentioned by another writer?", answer: "D", tags: ["detail"], explanation: "D's mentoring scheme answers the learning problem raised by A and C." },
      { number: 40, question: "Which writer raises an issue that goes beyond the workplace itself?", answer: "B", tags: ["inference"], explanation: "B asks what will happen to city centres built around commuting." },
    ],
  },
  {
    part: "reading-7",
    title: "Learning to read the sky",
    text: `When I signed up for a weekend course in weather forecasting, I expected charts and computer models. Instead, our instructor, a retired sailor called Edith, led us onto a hillside at dawn and told us to put our phones away.

[[41]]

That first morning, the sky looked to me like an unremarkable grey blanket. Edith saw something else entirely. She pointed out a faint ring around the sun, which she said meant ice crystals high up and, very probably, rain within a day.

[[42]]

By the second day I had started to see what she saw, or at least some of it. The low, ragged clouds racing beneath a higher, slower layer told us the wind was changing. A sudden stillness in the birdsong warned of a shower minutes before it arrived.

[[43]]

I still check the forecast on my phone. But I now look up first, and more often than not, the sky has already told me what the app is about to say.`,
    paragraphs: [
      { key: "A", text: "She was right, of course. By the following afternoon we were sheltering in a barn, soaked through, while she explained how sailors had relied on such signs for centuries before anyone had heard of a satellite." },
      { key: "B", text: "Her reasoning was simple. Technology, she said, had made us lazy observers. We trust a symbol on a screen more than the evidence above our heads, and in doing so we have lost a skill our grandparents took for granted." },
      { key: "C", text: "None of this, she insisted, made modern forecasting obsolete. The point was not to replace the experts but to understand what they were looking at, and to notice when the local picture differed from the national one." },
      { key: "D", text: "Satellite images, in contrast, can be misleading, because they show only the tops of clouds and tell us nothing about the conditions at ground level where most of us actually live." },
    ],
    items: [
      { number: 41, answer: "B", tags: ["text-organisation"], explanation: "‘Her reasoning’ explains why Edith told them to put their phones away." },
      { number: 42, answer: "A", tags: ["text-organisation"], explanation: "‘She was right, of course’ confirms her prediction of rain within a day." },
      { number: 43, answer: "C", tags: ["text-organisation"], explanation: "‘None of this… made modern forecasting obsolete’ leads into the writer still checking the app." },
    ],
  },
  {
    part: "reading-8",
    title: "Four people who changed careers",
    sections: [
      {
        key: "A",
        title: "From lawyer to baker",
        text: "After twelve years in corporate law, Marta Lind opened a bakery in her home town. She admits the first year was financially frightening, and that she underestimated how physically demanding the work would be. What surprised her most, though, was how quickly her old negotiating skills proved useful when dealing with suppliers.",
      },
      {
        key: "B",
        title: "From engineer to teacher",
        text: "Daniel Osei left a well-paid engineering job to teach physics in a secondary school. He had volunteered at a science club for years before making the move, so he knew what to expect. His only regret is not changing sooner; he says he had been putting it off out of fear of what his family would think.",
      },
      {
        key: "C",
        title: "From journalist to gardener",
        text: "Sofia Ricci spent two decades chasing deadlines before retraining as a garden designer. She describes the change as a gradual one: she studied part-time for three years while still writing. She now earns considerably less, but insists she has never once looked back with longing at the newsroom.",
      },
      {
        key: "D",
        title: "From banker to nurse",
        text: "When Luke Hart announced he was leaving banking to train as a nurse, several colleagues assumed he was joking. The training was tougher than he had imagined, and he nearly gave up in his first year. A mentor on the ward persuaded him to stay, and he is now responsible for training new staff himself.",
      },
    ],
    items: [
      { number: 47, question: "found that skills from a previous job were unexpectedly useful", answer: "A", tags: ["detail"] },
      { number: 48, question: "considered abandoning the new career at an early stage", answer: "D", tags: ["detail"] },
      { number: 49, question: "had relevant experience before making the change", answer: "B", tags: ["detail"] },
      { number: 50, question: "made the change over a long period", answer: "C", tags: ["detail"] },
      { number: 51, question: "was not taken seriously by other people", answer: "D", tags: ["detail"] },
      { number: 52, question: "delayed the decision because of others' opinions", answer: "B", tags: ["detail"] },
    ],
  },
];
