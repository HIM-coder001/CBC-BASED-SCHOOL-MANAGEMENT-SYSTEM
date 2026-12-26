/**
 * Full CBC Curriculum — Pre-Primary (PP1–PP2) to Senior School (Grade 10–12)
 * Structure: LearningArea → Strands → SubStrands
 */
import { bandForGrade, normalizeGrade, normalizePathway } from "./cbcLevels.js";

const toStrands = (strands = []) =>
  strands.map(([name, subStrands]) => ({ name, subStrands }));

const buildAreas = (grade, entries) =>
  entries.map(([name, strands]) => ({ name, grade, strands: toStrands(strands) }));

// ══════════════════════════════════════════════════════════════════════════
// PRE-PRIMARY — PP1 & PP2 Activity Areas
// ══════════════════════════════════════════════════════════════════════════
const PRE_PRIMARY_PROGRESSION = {
  PP1: [
    ["Language Activities", [
      ["Listening and Speaking", ["Listening to Stories", "Following Instructions", "Rhymes and Songs", "Naming Objects"]],
      ["Reading Readiness", ["Picture Reading", "Visual Discrimination", "Letter Recognition", "Print Awareness"]],
      ["Writing Readiness", ["Fine Motor Skills", "Pencil Grip", "Pattern Tracing", "Name Recognition"]],
    ]],
    ["Mathematical Activities", [
      ["Numbers", ["Counting 1–10", "Number Recognition", "Number Value", "Matching Quantities"]],
      ["Measurement", ["Size and Comparison", "Long and Short", "Heavy and Light", "Day and Night"]],
      ["Geometry and Patterns", ["Common Shapes", "Simple Patterns", "Position and Direction", "Sorting Objects"]],
    ]],
    ["Environmental Activities", [
      ["Our Home and School", ["Family Members", "My School", "Personal Belongings", "Rooms and Spaces"]],
      ["Weather and Our Environment", ["Weather Changes", "Water Around Us", "Plants and Animals", "Caring for the Environment"]],
      ["Health and Safety", ["Personal Hygiene", "Clean Water", "Safe Play", "Healthy Habits"]],
    ]],
    ["Psychomotor and Creative Activities", [
      ["Fine Motor Skills", ["Cutting and Pasting", "Moulding", "Beadwork", "Drawing and Colouring"]],
      ["Gross Motor Skills", ["Running and Jumping", "Balancing", "Ball Games", "Outdoor Play"]],
      ["Creative Arts", ["Singing", "Dancing", "Storytelling", "Pretend Play"]],
    ]],
    ["Religious Activities", [
      ["Religious Stories", ["Creation Stories", "Stories of Faith", "Moral Stories", "Religious Songs"]],
      ["Religious Practices", ["Prayers", "Places of Worship", "Festivals", "Sharing and Giving"]],
      ["Values and Relationships", ["Sharing and Caring", "Honesty", "Respect", "Forgiveness"]],
    ]],
  ],
  PP2: [
    ["Language Activities", [
      ["Listening and Speaking", ["Listening Comprehension", "Story Retelling", "Conversation", "Reciting Rhymes"]],
      ["Reading Readiness", ["Letter Sounds", "Sound Blending", "Picture Stories", "Sight Words"]],
      ["Writing Readiness", ["Pencil Control", "Letter Formation", "Pattern Writing", "Writing My Name"]],
    ]],
    ["Mathematical Activities", [
      ["Numbers", ["Counting 1–20", "Number Recognition", "Number Value", "Ordering Numbers"]],
      ["Measurement", ["Size and Comparison", "Long and Short", "Heavy and Light", "Time and Sequence"]],
      ["Geometry and Patterns", ["Shapes Around Us", "Extending Patterns", "Position and Direction", "Grouping Data"]],
    ]],
    ["Environmental Activities", [
      ["Our Home and School", ["Family Roles", "Our School Community", "Caring for Belongings", "Keeping School Clean"]],
      ["Weather and Our Environment", ["Weather and Clothing", "Uses of Water", "Caring for Plants and Animals", "Recycling and Waste"]],
      ["Health and Safety", ["Personal Hygiene", "Food Safety", "Road Safety", "Healthy Living"]],
    ]],
    ["Psychomotor and Creative Activities", [
      ["Fine Motor Skills", ["Cutting and Pasting", "Moulding and Modelling", "Threading", "Drawing and Painting"]],
      ["Gross Motor Skills", ["Running and Chasing", "Balancing", "Ball Games", "Obstacle Play"]],
      ["Creative Arts", ["Singing and Rhythm", "Dancing", "Role Play", "Creative Storytelling"]],
    ]],
    ["Religious Activities", [
      ["Religious Stories", ["Creation Stories", "Stories of Faith", "Moral Stories", "Religious Songs"]],
      ["Religious Practices", ["Prayers", "Places of Worship", "Festivals", "Sharing and Giving"]],
      ["Values and Relationships", ["Sharing and Caring", "Honesty", "Respect", "Forgiveness"]],
    ]],
  ],
};

const PRE_PRIMARY_CURRICULUM = Object.entries(PRE_PRIMARY_PROGRESSION).flatMap(([grade, entries]) =>
  buildAreas(grade, entries)
);

// ══════════════════════════════════════════════════════════════════════════
// LOWER PRIMARY — Grades 1–3
// ══════════════════════════════════════════════════════════════════════════
const LOWER_PRIMARY_AREAS = [
  ["english", "English"],
  ["kiswahili", "Kiswahili / KSL"],
  ["mathematics", "Mathematics"],
  ["environmental", "Environmental Activities"],
  ["hygiene", "Hygiene and Nutrition Activities"],
  ["religious", "Religious Education Activities"],
  ["movement", "Movement and Creative Activities"],
];

const LOWER_PRIMARY_PROGRESSION = {
  "1": {
    english: [
      ["Listening and Speaking", ["Listening to Instructions", "Greetings and Politeness", "Rhymes and Songs", "Naming Objects"]],
      ["Reading", ["Letter Sounds", "Phonics and Word Recognition", "Picture Reading", "Simple Sentences"]],
      ["Writing", ["Handwriting Practice", "Letter Formation", "Word Writing", "Simple Sentences"]],
      ["Grammar and Language Use", ["Nouns and Pronouns", "Simple Present Tense", "Plurals", "Capital Letters and Full Stops"]],
    ],
    kiswahili: [
      ["Kusikiliza na Kuzungumza", ["Kusikiliza", "Kuzungumza", "Salamu na Adabu", "Nyimbo na Mashairi"]],
      ["Kusoma", ["Herufi", "Silabi", "Maneno Rahisi", "Sentensi Fupi"]],
      ["Kuandika", ["Kushika Kalamu", "Kuandika Herufi", "Kuandika Maneno", "Sentensi Fupi"]],
      ["Sarufi", ["Nomino", "Vitenzi", "Vivumishi", "Uakifishaji wa Msingi"]],
      ["Kenyan Sign Language", ["Sign Recognition", "Fingerspelling", "Everyday Signs", "Visual Communication"]],
    ],
    mathematics: [
      ["Numbers", ["Counting 1–50", "Number Recognition", "Place Value", "Addition and Subtraction"]],
      ["Measurement", ["Length", "Mass", "Capacity", "Time"]],
      ["Geometry", ["2D Shapes", "3D Objects", "Position and Direction", "Patterns"]],
      ["Data Handling", ["Sorting", "Grouping", "Pictographs", "Interpreting Data"]],
    ],
    environmental: [
      ["Social Environment", ["My Family", "My School", "Community Helpers", "Our Market"]],
      ["Natural Environment", ["Weather", "Water", "Plants", "Animals"]],
      ["Health and Safety", ["Personal Hygiene", "Clean Surroundings", "Food Safety", "Road Safety"]],
    ],
    hygiene: [
      ["Personal Hygiene", ["Washing Hands", "Brushing Teeth", "Bathing", "Clean Clothing"]],
      ["Food and Nutrition", ["Food Groups", "Healthy Meals", "Clean Food", "Table Manners"]],
      ["Health Practices", ["Rest and Sleep", "Physical Exercise", "Toilet Use", "Immunization Awareness"]],
    ],
    religious: [
      ["Christian Religious Education", ["Creation", "Bible Stories", "Prayers", "Christian Values"]],
      ["Islamic Religious Education", ["Quran", "Pillars of Islam", "Prayers", "Islamic Values"]],
      ["Hindu Religious Education", ["Hindu Scriptures", "Hindu Values", "Worship", "Festivals"]],
    ],
    movement: [
      ["Sports and Movement", ["Locomotor Movements", "Balancing", "Ball Games", "Outdoor Play"]],
      ["Creative Arts", ["Drawing and Colouring", "Modelling", "Craft", "Pattern Making"]],
      ["Music and Dance", ["Singing", "Rhythm Games", "Dancing", "Percussion"]],
    ],
  },
  "2": {
    english: [
      ["Listening and Speaking", ["Listening Comprehension", "Polite Expressions", "Storytelling", "Oral Presentation"]],
      ["Reading", ["Letter Sounds", "Sight Words", "Reading Fluency", "Reading Comprehension"]],
      ["Writing", ["Handwriting", "Word Building", "Sentence Writing", "Short Compositions"]],
      ["Grammar and Language Use", ["Nouns and Verbs", "Present and Past Tense", "Adjectives", "Punctuation"]],
    ],
    kiswahili: [
      ["Kusikiliza na Kuzungumza", ["Kusikiliza Hadithi", "Mazungumzo", "Matamshi", "Hadithi Fupi"]],
      ["Kusoma", ["Silabi", "Maneno", "Usomaji wa Sentensi", "Ufahamu wa Kusoma"]],
      ["Kuandika", ["Kuandika Maneno", "Kuandika Sentensi", "Insha Fupi", "Uakifishaji"]],
      ["Sarufi", ["Nomino", "Vitenzi", "Vivumishi", "Wakati"]],
      ["Kenyan Sign Language", ["Sign Recognition", "Fingerspelling", "Everyday Signs", "Visual Communication"]],
    ],
    mathematics: [
      ["Numbers", ["Counting 1–100", "Place Value", "Addition with Carrying", "Subtraction with Borrowing"]],
      ["Measurement", ["Length", "Mass", "Capacity", "Money and Time"]],
      ["Geometry", ["2D Shapes and Properties", "3D Objects", "Symmetry", "Patterns"]],
      ["Data Handling", ["Collecting Data", "Tables", "Pictographs", "Interpreting Data"]],
    ],
    environmental: [
      ["Social Environment", ["Family and Relationships", "School Community", "Community Services", "Transport"]],
      ["Natural Environment", ["Water Sources", "Soil", "Weather and Seasons", "Plants and Animals"]],
      ["Health and Safety", ["Personal Hygiene", "Sanitation", "Food Safety", "Safety at Home and School"]],
    ],
    hygiene: [
      ["Personal Hygiene", ["Hand Washing", "Dental Care", "Body Care", "Clean Clothing"]],
      ["Food and Nutrition", ["Balanced Meals", "Food Groups", "Food Preparation", "Safe Food Handling"]],
      ["Health Practices", ["Physical Exercise", "Rest and Sleep", "Disease Prevention", "First Aid Basics"]],
    ],
    religious: [
      ["Christian Religious Education", ["Creation", "Bible Stories", "Prayers", "Christian Values"]],
      ["Islamic Religious Education", ["Quran", "Pillars of Islam", "Prayers", "Islamic Values"]],
      ["Hindu Religious Education", ["Hindu Scriptures", "Hindu Values", "Worship", "Festivals"]],
    ],
    movement: [
      ["Sports and Movement", ["Locomotor and Non-Locomotor Skills", "Balancing", "Ball Games", "Rhythmic Movement"]],
      ["Creative Arts", ["Drawing and Painting", "Craft", "Modelling", "Paper Craft"]],
      ["Music and Dance", ["Singing", "Rhythm and Tempo", "Traditional Dances", "Percussion"]],
    ],
  },
  "3": {
    english: [
      ["Listening and Speaking", ["Listening for Details", "Conversation Skills", "Debate and Discussion", "Oral Presentation"]],
      ["Reading", ["Reading Fluency", "Vocabulary Development", "Comprehension", "Reading for Pleasure"]],
      ["Writing", ["Handwriting", "Sentence Construction", "Paragraph Writing", "Creative Writing"]],
      ["Grammar and Language Use", ["Parts of Speech", "Tenses", "Punctuation", "Sentence Structure"]],
    ],
    kiswahili: [
      ["Kusikiliza na Kuzungumza", ["Kusikiliza kwa Makini", "Mazungumzo", "Matamshi", "Kujieleza"]],
      ["Kusoma", ["Usomaji wa Haraka", "Ufahamu wa Kusoma", "Msamiati", "Kusoma kwa Burudani"]],
      ["Kuandika", ["Kuandika Sentensi", "Insha Fupi", "Uandishi wa Habari", "Uakifishaji"]],
      ["Sarufi", ["Nomino", "Vitenzi", "Vivumishi", "Viunganishi"]],
      ["Kenyan Sign Language", ["Sign Recognition", "Fingerspelling", "Everyday Signs", "Visual Communication"]],
    ],
    mathematics: [
      ["Numbers", ["Whole Numbers to 1000", "Multiplication", "Division", "Fractions"]],
      ["Measurement", ["Length and Perimeter", "Mass", "Capacity", "Time and Money"]],
      ["Geometry", ["2D Shapes", "3D Objects", "Angles", "Patterns and Symmetry"]],
      ["Data Handling", ["Collecting Data", "Bar Charts", "Pictographs", "Interpreting Data"]],
    ],
    environmental: [
      ["Social Environment", ["Family and Culture", "School and Community", "County and Leaders", "Transport and Communication"]],
      ["Natural Environment", ["Weather and Climate", "Water Conservation", "Soil and Land", "Conservation"]],
      ["Health and Safety", ["Personal Hygiene", "Environmental Health", "Food and Nutrition", "Safety and First Aid"]],
    ],
    hygiene: [
      ["Personal Hygiene", ["Personal Care", "Dental and Eye Care", "Clean Clothing", "Puberty Awareness"]],
      ["Food and Nutrition", ["Food Groups", "Meal Planning", "Food Storage", "Food Safety"]],
      ["Health Practices", ["Physical Activity", "Rest and Sleep", "Disease Prevention", "First Aid and Safety"]],
    ],
    religious: [
      ["Christian Religious Education", ["Creation", "Bible Stories", "Prayers", "Christian Values"]],
      ["Islamic Religious Education", ["Quran", "Pillars of Islam", "Prayers", "Islamic Values"]],
      ["Hindu Religious Education", ["Hindu Scriptures", "Hindu Values", "Worship", "Festivals"]],
    ],
    movement: [
      ["Sports and Movement", ["Athletics Basics", "Balancing and Coordination", "Team Games", "Traditional Games"]],
      ["Creative Arts", ["Drawing and Painting", "Modelling", "Craft", "Portfolio Display"]],
      ["Music and Dance", ["Singing", "Rhythm and Movement", "Traditional Dance", "Musical Instruments"]],
    ],
  },
};

const LOWER_PRIMARY_CURRICULUM = Object.entries(LOWER_PRIMARY_PROGRESSION).flatMap(([grade, areas]) =>
  LOWER_PRIMARY_AREAS.map(([key, name]) => ({
    name,
    grade,
    strands: toStrands(areas[key]),
  }))
);

const UPPER_AND_JUNIOR_CURRICULUM = [
  {
    name: "English", grade: "4",
    strands: [
      { name: "Listening and Speaking", subStrands: ["Listening Comprehension", "Oral Presentation", "Conversation Skills", "Pronunciation and Intonation"] },
      { name: "Reading", subStrands: ["Phonics and Word Recognition", "Reading Fluency", "Reading Comprehension", "Vocabulary Development"] },
      { name: "Writing", subStrands: ["Handwriting", "Sentence Construction", "Paragraph Writing", "Creative Writing"] },
      { name: "Grammar and Language Use", subStrands: ["Parts of Speech", "Tenses", "Punctuation", "Sentence Structure"] },
    ],
  },
  {
    name: "Kiswahili", grade: "4",
    strands: [
      { name: "Kusikiliza na Kuzungumza", subStrands: ["Usikilizaji", "Mazungumzo", "Matamshi", "Hadithi"] },
      { name: "Kusoma", subStrands: ["Usomaji wa Haraka", "Ufahamu wa Kusoma", "Msamiati"] },
      { name: "Kuandika", subStrands: ["Uandishi wa Maandishi", "Insha", "Sarufi katika Uandishi"] },
      { name: "Sarufi", subStrands: ["Nomino", "Vitenzi", "Vivumishi", "Viunganishi"] },
    ],
  },
  {
    name: "Mathematics", grade: "4",
    strands: [
      { name: "Numbers", subStrands: ["Whole Numbers", "Fractions", "Decimals", "Percentages"] },
      { name: "Measurement", subStrands: ["Length", "Mass", "Capacity", "Time", "Area and Perimeter"] },
      { name: "Geometry", subStrands: ["2D Shapes", "3D Objects", "Lines and Angles"] },
      { name: "Data Handling", subStrands: ["Collecting Data", "Representing Data", "Interpreting Data"] },
    ],
  },
  {
    name: "Science and Technology", grade: "4",
    strands: [
      { name: "Living Things", subStrands: ["Plants", "Animals", "Human Body", "Ecosystems"] },
      { name: "Non-Living Things", subStrands: ["Matter and Materials", "Forces and Energy", "Water"] },
      { name: "Technology", subStrands: ["Simple Machines", "ICT Basics", "Innovation and Design"] },
    ],
  },
  {
    name: "Social Studies", grade: "4",
    strands: [
      { name: "Our Environment", subStrands: ["Physical Features", "Climate and Weather", "Natural Resources"] },
      { name: "Our Community", subStrands: ["Family and Community", "Culture and Heritage", "Civic Responsibility"] },
      { name: "History and Government", subStrands: ["Kenya's History", "Government Structures", "National Values"] },
    ],
  },
  {
    name: "Religious Education", grade: "4",
    strands: [
      { name: "Christian Religious Education", subStrands: ["Creation", "The Bible", "Jesus Christ", "Christian Living"] },
      { name: "Islamic Religious Education", subStrands: ["Quran", "Pillars of Islam", "Islamic Values", "Prophet Muhammad"] },
      { name: "Hindu Religious Education", subStrands: ["Hindu Scriptures", "Hindu Values", "Worship", "Festivals"] },
    ],
  },
  {
    name: "Agriculture and Nutrition", grade: "4",
    strands: [
      { name: "Agriculture", subStrands: ["Crop Production", "Animal Husbandry", "Soil and Water Conservation"] },
      { name: "Nutrition", subStrands: ["Food Groups", "Balanced Diet", "Food Preparation", "Food Safety"] },
    ],
  },
  {
    name: "Creative Arts", grade: "4",
    strands: [
      { name: "Visual Arts", subStrands: ["Drawing and Painting", "Craft", "Sculpture"] },
      { name: "Performing Arts", subStrands: ["Music", "Dance", "Drama"] },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // UPPER PRIMARY — Grade 5
   

  {
    name: "English", grade: "5",
    strands: [
      { name: "Listening and Speaking", subStrands: ["Listening Comprehension", "Oral Presentation", "Debate and Discussion", "Pronunciation"] },
      { name: "Reading", subStrands: ["Reading Fluency", "Reading Comprehension", "Vocabulary Development", "Critical Reading"] },
      { name: "Writing", subStrands: ["Composition Writing", "Letter Writing", "Creative Writing", "Report Writing"] },
      { name: "Grammar and Language Use", subStrands: ["Parts of Speech", "Tenses", "Punctuation", "Direct and Indirect Speech"] },
    ],
  },
  {
    name: "Kiswahili", grade: "5",
    strands: [
      { name: "Kusikiliza na Kuzungumza", subStrands: ["Usikilizaji", "Mazungumzo", "Mjadala", "Hadithi"] },
      { name: "Kusoma", subStrands: ["Usomaji wa Haraka", "Ufahamu", "Msamiati", "Usomaji wa Kina"] },
      { name: "Kuandika", subStrands: ["Insha", "Barua", "Ripoti", "Uandishi wa Ubunifu"] },
      { name: "Sarufi", subStrands: ["Nomino", "Vitenzi", "Vivumishi", "Sentensi"] },
    ],
  },
  {
    name: "Mathematics", grade: "5",
    strands: [
      { name: "Numbers", subStrands: ["Whole Numbers", "Fractions", "Decimals", "Percentages", "Ratio and Proportion"] },
      { name: "Measurement", subStrands: ["Length", "Mass", "Capacity", "Time", "Area and Perimeter", "Volume"] },
      { name: "Geometry", subStrands: ["2D Shapes", "3D Objects", "Lines and Angles", "Symmetry"] },
      { name: "Data Handling", subStrands: ["Collecting Data", "Frequency Tables", "Bar Graphs", "Pie Charts"] },
    ],
  },
  {
    name: "Science and Technology", grade: "5",
    strands: [
      { name: "Living Things", subStrands: ["Classification of Living Things", "Nutrition in Plants", "Nutrition in Animals", "Reproduction"] },
      { name: "Non-Living Things", subStrands: ["States of Matter", "Heat and Temperature", "Light", "Sound"] },
      { name: "Technology", subStrands: ["Simple Machines", "Electricity Basics", "ICT Applications"] },
    ],
  },
  {
    name: "Social Studies", grade: "5",
    strands: [
      { name: "Our Environment", subStrands: ["Landforms", "Climate Zones", "Natural Resources", "Environmental Conservation"] },
      { name: "Our Community", subStrands: ["Cultural Diversity", "Economic Activities", "Trade and Commerce"] },
      { name: "History and Government", subStrands: ["Pre-Colonial Kenya", "Colonial Period", "Independence", "Constitution"] },
    ],
  },
  {
    name: "Religious Education", grade: "5",
    strands: [
      { name: "Christian Religious Education", subStrands: ["Old Testament", "New Testament", "Christian Values", "Prayer and Worship"] },
      { name: "Islamic Religious Education", subStrands: ["Quran Recitation", "Hadith", "Islamic History", "Moral Values"] },
      { name: "Hindu Religious Education", subStrands: ["Vedas", "Hindu Deities", "Dharma", "Festivals and Celebrations"] },
    ],
  },
  {
    name: "Agriculture and Nutrition", grade: "5",
    strands: [
      { name: "Agriculture", subStrands: ["Crop Husbandry", "Livestock Keeping", "Horticulture", "Soil Management"] },
      { name: "Nutrition", subStrands: ["Nutrients and Functions", "Meal Planning", "Food Preservation", "Hygiene"] },
    ],
  },
  {
    name: "Creative Arts", grade: "5",
    strands: [
      { name: "Visual Arts", subStrands: ["Drawing", "Painting", "Printmaking", "Textile Art"] },
      { name: "Performing Arts", subStrands: ["Vocal Music", "Instrumental Music", "Dance Forms", "Drama and Theatre"] },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // UPPER PRIMARY — Grade 6
  // ══════════════════════════════════════════════════════════════════════════

  {
    name: "English", grade: "6",
    strands: [
      { name: "Listening and Speaking", subStrands: ["Listening Comprehension", "Public Speaking", "Debate", "Storytelling"] },
      { name: "Reading", subStrands: ["Reading Fluency", "Comprehension Strategies", "Literary Analysis", "Research Skills"] },
      { name: "Writing", subStrands: ["Essay Writing", "Creative Writing", "Formal Letters", "Research Writing"] },
      { name: "Grammar and Language Use", subStrands: ["Advanced Grammar", "Figurative Language", "Vocabulary", "Editing"] },
    ],
  },
  {
    name: "Kiswahili", grade: "6",
    strands: [
      { name: "Kusikiliza na Kuzungumza", subStrands: ["Usikilizaji wa Kina", "Hotuba", "Mjadala", "Usimulizi"] },
      { name: "Kusoma", subStrands: ["Usomaji wa Haraka", "Ufahamu wa Kina", "Uchambuzi wa Fasihi"] },
      { name: "Kuandika", subStrands: ["Insha za Hoja", "Barua Rasmi", "Ripoti", "Utafiti"] },
      { name: "Sarufi", subStrands: ["Sarufi ya Juu", "Lugha ya Picha", "Msamiati wa Juu"] },
    ],
  },
  {
    name: "Mathematics", grade: "6",
    strands: [
      { name: "Numbers", subStrands: ["Integers", "Fractions and Decimals", "Percentages", "Ratio and Proportion", "Squares and Square Roots"] },
      { name: "Measurement", subStrands: ["Length and Distance", "Mass and Weight", "Capacity and Volume", "Time", "Area", "Perimeter"] },
      { name: "Geometry", subStrands: ["Angles", "Triangles", "Quadrilaterals", "Circles", "3D Shapes"] },
      { name: "Algebra", subStrands: ["Patterns and Sequences", "Simple Equations", "Expressions"] },
      { name: "Data Handling", subStrands: ["Mean, Mode, Median", "Graphs", "Probability Basics"] },
    ],
  },
  {
    name: "Science and Technology", grade: "6",
    strands: [
      { name: "Living Things", subStrands: ["Cell Structure", "Photosynthesis", "Respiration", "Reproduction in Plants", "Reproduction in Animals"] },
      { name: "Non-Living Things", subStrands: ["Mixtures and Solutions", "Acids and Bases", "Electricity", "Magnetism"] },
      { name: "Technology", subStrands: ["Computer Applications", "Internet Safety", "Simple Programming", "Innovation"] },
    ],
  },
  {
    name: "Social Studies", grade: "6",
    strands: [
      { name: "Our Environment", subStrands: ["Map Reading", "Climate Change", "Sustainable Development"] },
      { name: "Our Community", subStrands: ["Governance", "Human Rights", "Gender and Inclusion"] },
      { name: "History and Government", subStrands: ["African History", "Kenya's Government", "Regional and Global Organizations"] },
    ],
  },
  {
    name: "Religious Education", grade: "6",
    strands: [
      { name: "Christian Religious Education", subStrands: ["Prophets", "Miracles of Jesus", "The Church", "Christian Ethics"] },
      { name: "Islamic Religious Education", subStrands: ["Fiqh", "Seerah", "Islamic Ethics", "Community Service"] },
      { name: "Hindu Religious Education", subStrands: ["Karma and Dharma", "Hindu Philosophy", "Service to Society"] },
    ],
  },
  {
    name: "Agriculture and Nutrition", grade: "6",
    strands: [
      { name: "Agriculture", subStrands: ["Crop Diseases and Pests", "Irrigation", "Agribusiness", "Environmental Conservation"] },
      { name: "Nutrition", subStrands: ["Nutritional Disorders", "Special Diets", "Food Technology", "Consumer Education"] },
    ],
  },
  {
    name: "Creative Arts", grade: "6",
    strands: [
      { name: "Visual Arts", subStrands: ["Advanced Drawing", "Mixed Media", "Digital Art Basics", "Art Appreciation"] },
      { name: "Performing Arts", subStrands: ["Choral Music", "Composition", "Contemporary Dance", "Script Writing"] },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // JUNIOR SECONDARY — Grade 7
  // ══════════════════════════════════════════════════════════════════════════

  {
    name: "English", grade: "7",
    strands: [
      { name: "Listening and Speaking", subStrands: ["Listening for Information", "Formal Presentations", "Debate and Argumentation"] },
      { name: "Reading", subStrands: ["Comprehension", "Literary Texts", "Informational Texts", "Critical Reading"] },
      { name: "Writing", subStrands: ["Argumentative Writing", "Narrative Writing", "Expository Writing", "Research Writing"] },
      { name: "Language Use", subStrands: ["Grammar in Context", "Vocabulary Enrichment", "Stylistic Devices"] },
    ],
  },
  {
    name: "Kiswahili", grade: "7",
    strands: [
      { name: "Kusikiliza na Kuzungumza", subStrands: ["Usikilizaji wa Habari", "Uwasilishaji Rasmi", "Mjadala"] },
      { name: "Kusoma", subStrands: ["Ufahamu", "Fasihi", "Usomaji wa Kina"] },
      { name: "Kuandika", subStrands: ["Insha za Hoja", "Uandishi wa Ubunifu", "Utafiti"] },
      { name: "Sarufi na Matumizi ya Lugha", subStrands: ["Sarufi ya Juu", "Msamiati", "Mitindo ya Lugha"] },
    ],
  },
  {
    name: "Mathematics", grade: "7",
    strands: [
      { name: "Numbers", subStrands: ["Integers", "Rational Numbers", "Irrational Numbers", "Number Bases"] },
      { name: "Algebra", subStrands: ["Algebraic Expressions", "Linear Equations", "Inequalities", "Simultaneous Equations"] },
      { name: "Geometry", subStrands: ["Angles and Lines", "Triangles", "Quadrilaterals", "Circles", "Constructions"] },
      { name: "Measurement", subStrands: ["Area", "Volume", "Surface Area", "Speed and Distance"] },
      { name: "Statistics and Probability", subStrands: ["Data Collection", "Measures of Central Tendency", "Probability"] },
    ],
  },
  {
    name: "Integrated Science", grade: "7",
    strands: [
      { name: "Biology", subStrands: ["Cell Biology", "Nutrition", "Transport in Living Things", "Reproduction"] },
      { name: "Chemistry", subStrands: ["Matter and Its Properties", "Mixtures and Separation", "Acids, Bases and Salts"] },
      { name: "Physics", subStrands: ["Forces and Motion", "Energy", "Waves", "Electricity"] },
    ],
  },
  {
    name: "Social Studies", grade: "7",
    strands: [
      { name: "Geography", subStrands: ["Physical Geography", "Human Geography", "Map Work", "Environmental Issues"] },
      { name: "History", subStrands: ["African Civilizations", "Colonial History", "Independence Movements"] },
      { name: "Civics", subStrands: ["Government and Democracy", "Human Rights", "Citizenship"] },
    ],
  },
  {
    name: "Religious Education", grade: "7",
    strands: [
      { name: "Christian Religious Education", subStrands: ["Biblical Teachings", "Christian Ethics", "Church and Society"] },
      { name: "Islamic Religious Education", subStrands: ["Quran and Hadith", "Islamic Jurisprudence", "Islamic History"] },
      { name: "Hindu Religious Education", subStrands: ["Hindu Texts", "Ethics and Values", "Hindu Society"] },
    ],
  },
  {
    name: "Pre-Technical and Pre-Career Education", grade: "7",
    strands: [
      { name: "Technology", subStrands: ["Technical Drawing", "Workshop Safety", "Basic Electronics", "Computer Studies"] },
      { name: "Career Education", subStrands: ["Career Exploration", "Entrepreneurship", "Life Skills"] },
    ],
  },
  {
    name: "Agriculture and Nutrition", grade: "7",
    strands: [
      { name: "Agriculture", subStrands: ["Crop Science", "Animal Science", "Agricultural Economics", "Sustainable Farming"] },
      { name: "Nutrition and Food Technology", subStrands: ["Food Science", "Nutritional Requirements", "Food Processing"] },
    ],
  },
  {
    name: "Creative Arts and Sports", grade: "7",
    strands: [
      { name: "Visual and Performing Arts", subStrands: ["Fine Art", "Music Theory", "Drama", "Film and Media"] },
      { name: "Sports and Physical Education", subStrands: ["Athletics", "Team Sports", "Individual Sports", "Health and Fitness"] },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // JUNIOR SECONDARY — Grade 8
  // ══════════════════════════════════════════════════════════════════════════

  {
    name: "English", grade: "8",
    strands: [
      { name: "Listening and Speaking", subStrands: ["Critical Listening", "Persuasive Speaking", "Interviews", "Seminars"] },
      { name: "Reading", subStrands: ["Advanced Comprehension", "Poetry Analysis", "Prose Analysis", "Drama Analysis"] },
      { name: "Writing", subStrands: ["Formal Writing", "Creative Writing", "Academic Writing", "Digital Writing"] },
      { name: "Language Use", subStrands: ["Advanced Grammar", "Register and Style", "Language and Society"] },
    ],
  },
  {
    name: "Kiswahili", grade: "8",
    strands: [
      { name: "Kusikiliza na Kuzungumza", subStrands: ["Usikilizaji wa Kina", "Usemi wa Kushawishi", "Mahojiano"] },
      { name: "Kusoma", subStrands: ["Ushairi", "Hadithi Fupi", "Tamthilia", "Riwaya"] },
      { name: "Kuandika", subStrands: ["Uandishi Rasmi", "Uandishi wa Ubunifu", "Uandishi wa Kitaaluma"] },
      { name: "Sarufi na Matumizi ya Lugha", subStrands: ["Sarufi ya Juu", "Rejista", "Lugha na Jamii"] },
    ],
  },
  {
    name: "Mathematics", grade: "8",
    strands: [
      { name: "Numbers and Algebra", subStrands: ["Quadratic Expressions", "Quadratic Equations", "Indices and Logarithms"] },
      { name: "Geometry and Measurement", subStrands: ["Pythagoras Theorem", "Trigonometry Basics", "Vectors", "Transformations"] },
      { name: "Statistics and Probability", subStrands: ["Frequency Distribution", "Cumulative Frequency", "Probability Trees"] },
      { name: "Commercial Arithmetic", subStrands: ["Profit and Loss", "Simple Interest", "Compound Interest", "Hire Purchase"] },
    ],
  },
  {
    name: "Integrated Science", grade: "8",
    strands: [
      { name: "Biology", subStrands: ["Genetics Basics", "Ecology", "Disease and Immunity", "Biotechnology Introduction"] },
      { name: "Chemistry", subStrands: ["Atomic Structure", "Chemical Bonding", "Reactions", "Organic Chemistry Basics"] },
      { name: "Physics", subStrands: ["Mechanics", "Thermal Physics", "Optics", "Electromagnetism"] },
    ],
  },
  {
    name: "Social Studies", grade: "8",
    strands: [
      { name: "Geography", subStrands: ["Population", "Urbanization", "Economic Geography", "Regional Geography"] },
      { name: "History", subStrands: ["World Wars", "Cold War", "African Unity", "Kenya Post-Independence"] },
      { name: "Civics", subStrands: ["Constitution of Kenya", "Devolution", "International Relations"] },
    ],
  },
  {
    name: "Religious Education", grade: "8",
    strands: [
      { name: "Christian Religious Education", subStrands: ["Christian Social Teaching", "Bioethics", "Ecumenism"] },
      { name: "Islamic Religious Education", subStrands: ["Islamic Economics", "Family in Islam", "Contemporary Issues"] },
      { name: "Hindu Religious Education", subStrands: ["Hindu Philosophy", "Social Responsibility", "Modern Hinduism"] },
    ],
  },
  {
    name: "Pre-Technical and Pre-Career Education", grade: "8",
    strands: [
      { name: "Technology", subStrands: ["Advanced Technical Drawing", "Electronics", "Programming Basics", "Robotics Introduction"] },
      { name: "Career Education", subStrands: ["Career Planning", "Business Skills", "Financial Literacy"] },
    ],
  },
  {
    name: "Agriculture and Nutrition", grade: "8",
    strands: [
      { name: "Agriculture", subStrands: ["Soil Science", "Irrigation and Water Management", "Agribusiness Planning"] },
      { name: "Nutrition and Food Technology", subStrands: ["Food Biochemistry", "Diet and Disease", "Food Industry"] },
    ],
  },
  {
    name: "Creative Arts and Sports", grade: "8",
    strands: [
      { name: "Visual and Performing Arts", subStrands: ["Advanced Fine Art", "Music Composition", "Theatre Production", "Digital Media"] },
      { name: "Sports and Physical Education", subStrands: ["Sports Science", "Coaching Basics", "Sports Management", "Wellness"] },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // JUNIOR SECONDARY — Grade 9
  // ══════════════════════════════════════════════════════════════════════════

  {
    name: "English", grade: "9",
    strands: [
      { name: "Listening and Speaking", subStrands: ["Academic Discourse", "Formal Debates", "Presentations", "Media Literacy"] },
      { name: "Reading", subStrands: ["Extended Reading", "Critical Analysis", "Research Reading", "Digital Literacy"] },
      { name: "Writing", subStrands: ["Research Papers", "Argumentative Essays", "Portfolio Writing", "Digital Communication"] },
      { name: "Language Use", subStrands: ["Advanced Stylistics", "Language Variation", "Language and Power"] },
    ],
  },
  {
    name: "Kiswahili", grade: "9",
    strands: [
      { name: "Kusikiliza na Kuzungumza", subStrands: ["Mazungumzo ya Kitaaluma", "Midahalo", "Uwasilishaji"] },
      { name: "Kusoma", subStrands: ["Usomaji wa Kina", "Uchambuzi wa Fasihi", "Utafiti"] },
      { name: "Kuandika", subStrands: ["Makala ya Utafiti", "Insha za Hoja", "Uandishi wa Kidijitali"] },
      { name: "Sarufi na Matumizi ya Lugha", subStrands: ["Mitindo ya Lugha", "Lugha na Nguvu", "Lugha ya Kidijitali"] },
    ],
  },
  {
    name: "Mathematics", grade: "9",
    strands: [
      { name: "Numbers and Algebra", subStrands: ["Matrices", "Sequences and Series", "Binomial Theorem Basics"] },
      { name: "Geometry and Trigonometry", subStrands: ["Advanced Trigonometry", "3D Geometry", "Coordinate Geometry"] },
      { name: "Calculus Introduction", subStrands: ["Limits", "Differentiation Basics", "Integration Basics"] },
      { name: "Statistics and Probability", subStrands: ["Normal Distribution", "Hypothesis Testing Basics", "Correlation"] },
    ],
  },
  {
    name: "Integrated Science", grade: "9",
    strands: [
      { name: "Biology", subStrands: ["Evolution", "Genetics and Heredity", "Environmental Biology", "Human Health"] },
      { name: "Chemistry", subStrands: ["Electrochemistry", "Industrial Chemistry", "Environmental Chemistry"] },
      { name: "Physics", subStrands: ["Nuclear Physics Basics", "Electronics", "Astronomy Basics"] },
    ],
  },
  {
    name: "Social Studies", grade: "9",
    strands: [
      { name: "Geography", subStrands: ["Global Issues", "Climate Change", "Sustainable Development Goals"] },
      { name: "History", subStrands: ["Contemporary World History", "Globalization", "Technology and Society"] },
      { name: "Civics", subStrands: ["Global Citizenship", "International Law", "Human Rights in Practice"] },
    ],
  },
  {
    name: "Religious Education", grade: "9",
    strands: [
      { name: "Christian Religious Education", subStrands: ["Faith and Science", "Social Justice", "Christian Leadership"] },
      { name: "Islamic Religious Education", subStrands: ["Islamic Civilization", "Peace and Conflict", "Muslim Leadership"] },
      { name: "Hindu Religious Education", subStrands: ["Hindu Contributions to Civilization", "Interfaith Dialogue", "Hindu Leadership"] },
    ],
  },
  {
    name: "Pre-Technical and Pre-Career Education", grade: "9",
    strands: [
      { name: "Technology", subStrands: ["Advanced Programming", "Artificial Intelligence Basics", "Engineering Design", "Cybersecurity Basics"] },
      { name: "Career Education", subStrands: ["Career Pathways", "Entrepreneurship Project", "Work Readiness"] },
    ],
  },
  {
    name: "Agriculture and Nutrition", grade: "9",
    strands: [
      { name: "Agriculture", subStrands: ["Agricultural Research", "Climate-Smart Agriculture", "Agricultural Policy"] },
      { name: "Nutrition and Food Technology", subStrands: ["Food Security", "Nutrition Policy", "Food Innovation"] },
    ],
  },
  {
    name: "Creative Arts and Sports", grade: "9",
    strands: [
      { name: "Visual and Performing Arts", subStrands: ["Portfolio Development", "Professional Music", "Film Production", "Arts Entrepreneurship"] },
      { name: "Sports and Physical Education", subStrands: ["Elite Sports Training", "Sports Psychology", "Sports Business", "Community Sports"] },
    ],
  },
];

// ══════════════════════════════════════════════════════════════════════════
// SENIOR SCHOOL — Grades 10–12: Core Subjects + Pathways
// ══════════════════════════════════════════════════════════════════════════
const toSeniorAreas = (entries) =>
  entries.map(({ name, strands }) => ({ name, strands: toStrands(strands) }));

const SENIOR_CORE_SUBJECTS = toSeniorAreas([
  {
    name: "English Language",
    strands: [
      ["Listening and Speaking", ["Listening Comprehension", "Oral Presentation", "Debate and Discussion", "Public Speaking"]],
      ["Reading and Comprehension", ["Close Reading", "Critical Analysis", "Extensive Reading", "Media and Digital Texts"]],
      ["Writing", ["Academic Writing", "Creative Writing", "Argumentative Essays", "Functional Writing"]],
      ["Grammar and Language Use", ["Advanced Grammar", "Stylistics", "Punctuation and Editing", "Language and Meaning"]],
      ["Literature", ["Prose", "Poetry", "Drama", "Literary Appreciation"]],
    ],
  },
  {
    name: "Kiswahili / KSL",
    strands: [
      ["Kusikiliza na Kuzungumza", ["Kusikiliza kwa Ufaafu", "Mazungumzo", "Midahalo", "Uwasilishaji"]],
      ["Kusoma", ["Usomaji wa Kina", "Ufahamu wa Kusoma", "Uchambuzi wa Maandishi", "Utafiti"]],
      ["Kuandika", ["Insha za Kitaaluma", "Insha za Ubunifu", "Makala", "Uandishi wa Kidijitali"]],
      ["Sarufi na Matumizi ya Lugha", ["Mofolojia", "Sintaksia", "Fonolojia", "Mitindo ya Lugha"]],
      ["Fasihi", ["Riwaya", "Tamthilia", "Ushairi", "Hadithi Fupi"]],
    ],
  },
  {
    name: "Mathematics",
    strands: [
      ["Algebra and Functions", ["Polynomials", "Functions and Graphs", "Sequences and Series", "Matrices and Transformations"]],
      ["Geometry and Trigonometry", ["Trigonometric Functions", "Coordinate Geometry", "Vectors", "Three-Dimensional Geometry"]],
      ["Calculus", ["Limits and Continuity", "Differentiation", "Integration", "Applications of Calculus"]],
      ["Statistics and Probability", ["Data Representation", "Measures of Dispersion", "Probability", "Statistical Inference"]],
      ["Financial Mathematics", ["Simple and Compound Interest", "Annuities", "Investment and Risk", "Mathematical Modelling"]],
    ],
  },
  {
    name: "Physical Education and Sports",
    strands: [
      ["Athletics and Games", ["Track Events", "Field Events", "Team Games", "Individual Sports"]],
      ["Physical Fitness", ["Aerobic Fitness", "Strength and Endurance", "Flexibility", "Fitness Testing"]],
      ["Sports Skills and Tactics", ["Skill Acquisition", "Game Tactics", "Officiating", "Fair Play"]],
      ["Sports Science Basics", ["Human Movement", "Exercise and Health", "Sports Nutrition", "Injury Prevention"]],
      ["Health and Safety", ["Warm-Up and Cool-Down", "First Aid", "Personal Safety", "Healthy Lifestyles"]],
    ],
  },
  {
    name: "Life Skills and Citizenship",
    strands: [
      ["Personal Development", ["Self-Awareness", "Goal Setting", "Emotional Intelligence", "Resilience"]],
      ["Citizenship and Governance", ["Constitution and Rights", "Democracy and Elections", "National Values", "Global Citizenship"]],
      ["Health and Safety", ["Mental Health", "Substance Abuse Prevention", "Sexual Health", "Emergency Preparedness"]],
      ["Entrepreneurship and Financial Literacy", ["Entrepreneurial Mindset", "Budgeting and Saving", "Digital Financial Services", "Business Ethics"]],
      ["Relationships and Ethics", ["Healthy Relationships", "Conflict Resolution", "Integrity", "Social Responsibility"]],
    ],
  },
  {
    name: "Community Service Learning",
    strands: [
      ["Community Engagement", ["Community Needs Assessment", "Stakeholder Mapping", "Civic Participation", "Volunteering"]],
      ["Service Project Planning", ["Identifying a Project", "Goal Setting", "Resource Mobilisation", "Risk Assessment"]],
      ["Implementation and Reflection", ["Teamwork and Leadership", "Project Execution", "Monitoring and Evaluation", "Reflective Practice"]],
      ["Civic Responsibility", ["Social Justice", "Environmental Stewardship", "Advocacy and Awareness", "Ethical Service"]],
    ],
  },
]);

const SENIOR_PATHWAY_SUBJECTS = {
  STEM: toSeniorAreas([
    {
      name: "Biology",
      strands: [
        ["Cell Biology and Genetics", ["Cell Structure and Function", "Cell Division", "Mendelian Genetics", "Genetic Engineering"]],
        ["Human Physiology and Health", ["Transport and Circulation", "Respiration and Excretion", "Nervous and Endocrine Systems", "Immunity and Disease"]],
        ["Ecology and Environment", ["Ecosystems and Interactions", "Biodiversity and Conservation", "Human Impact on Ecosystems", "Climate Change and Biology"]],
        ["Evolution and Biodiversity", ["Evidence for Evolution", "Natural Selection", "Classification", "Adaptation"]],
        ["Biotechnology", ["Microbial Biotechnology", "Plant and Animal Biotechnology", "Ethics of Biotechnology", "Applied Research"]],
      ],
    },
    {
      name: "Chemistry",
      strands: [
        ["Atomic Structure and Bonding", ["Atomic Structure", "Periodicity", "Chemical Bonding", "Stoichiometry"]],
        ["Periodic Table and Inorganic Chemistry", ["Group Trends", "Transition Metals", "Extraction of Metals", "Inorganic Compounds"]],
        ["Organic Chemistry", ["Hydrocarbons", "Alcohols and Acids", "Polymers", "Organic Reactions"]],
        ["Physical Chemistry", ["States of Matter", "Energetics", "Rates of Reaction", "Chemical Equilibrium"]],
        ["Analytical and Industrial Chemistry", ["Volumetric Analysis", "Qualitative Analysis", "Industrial Processes", "Environmental Chemistry"]],
      ],
    },
    {
      name: "Physics",
      strands: [
        ["Mechanics and Motion", ["Kinematics", "Newton's Laws", "Work, Energy and Power", "Circular and Rotational Motion"]],
        ["Waves and Optics", ["Wave Properties", "Sound Waves", "Geometric Optics", "Wave Optics"]],
        ["Electricity and Magnetism", ["Electric Fields and Circuits", "Magnetic Effects", "Electromagnetic Induction", "Electronics"]],
        ["Thermal Physics", ["Heat and Temperature", "Thermal Expansion", "Gas Laws", "Thermodynamics Basics"]],
        ["Modern Physics", ["Atomic Structure", "Radioactivity", "Quantum Phenomena", "Nuclear Energy"]],
      ],
    },
    {
      name: "Advanced Mathematics",
      strands: [
        ["Further Algebra and Functions", ["Partial Fractions", "Binomial Expansion", "Logarithms and Exponentials", "Inequalities"]],
        ["Vectors and Matrices", ["Vector Geometry", "Matrix Operations", "Linear Transformations", "Systems of Equations"]],
        ["Complex Numbers", ["Algebra of Complex Numbers", "Argand Diagrams", "Roots of Polynomials", "Applications"]],
        ["Advanced Calculus", ["Rates of Change", "Area Under Curves", "Differential Equations Basics", "Numerical Approximation"]],
        ["Numerical Methods and Modelling", ["Iterative Methods", "Error Analysis", "Mathematical Modelling", "Computational Problem Solving"]],
      ],
    },
    {
      name: "Agriculture",
      strands: [
        ["Crop Production and Management", ["Soil Preparation", "Crop Husbandry", "Crop Protection", "Harvesting and Storage"]],
        ["Animal Production", ["Livestock Feeding", "Animal Health", "Breeding and Selection", "Animal Products"]],
        ["Soil Science and Water Management", ["Soil Fertility", "Irrigation and Drainage", "Water Harvesting", "Conservation Agriculture"]],
        ["Agricultural Economics and Marketing", ["Farm Records", "Costing and Budgeting", "Marketing Channels", "Agribusiness"]],
        ["Sustainable Agriculture", ["Organic Farming", "Climate-Smart Agriculture", "Agroforestry", "Food Security"]],
      ],
    },
    {
      name: "Computer Science",
      strands: [
        ["Programming Fundamentals", ["Problem Solving and Algorithms", "Control Structures", "Functions and Data Types", "Object-Oriented Programming"]],
        ["Data Structures and Algorithms", ["Arrays and Lists", "Stacks and Queues", "Searching and Sorting", "Algorithm Analysis"]],
        ["Computer Systems and Networking", ["Computer Architecture", "Operating Systems", "Network Protocols", "Network Security"]],
        ["Databases and Information Systems", ["Data Modelling", "SQL and Database Design", "Web and Mobile Systems", "System Development Life Cycle"]],
        ["Cybersecurity and Ethics", ["Cyber Threats", "Cryptography Basics", "Digital Ethics", "Privacy and Data Protection"]],
      ],
    },
    {
      name: "Home Science",
      strands: [
        ["Foods and Nutrition", ["Nutrients and Health", "Meal Planning", "Food Preparation", "Food Preservation"]],
        ["Clothing and Textiles", ["Fibres and Fabrics", "Garment Construction", "Textile Care", "Fashion and Culture"]],
        ["Home Management and Consumer Education", ["Resource Management", "Housing and Interior Design", "Consumer Rights", "Household Budgeting"]],
        ["Health and Hygiene", ["Family Health", "Sanitation", "Child Care", "First Aid"]],
        ["Family and Community Life", ["Family Relationships", "Communication", "Community Resources", "Sustainable Living"]],
      ],
    },
    {
      name: "Technical Drawing",
      strands: [
        ["Drawing Instruments and Standards", ["Drawing Equipment", "Line Work", "Lettering", "Drawing Standards"]],
        ["Orthographic Projection", ["Plans and Elevations", "First and Third Angle", "Dimensioning", "Sectional Views"]],
        ["Isometric and Oblique Drawing", ["Isometric Projection", "Oblique Projection", "Circles in Isometric", "Freehand Sketching"]],
        ["Sections and Development", ["Cross Sections", "Surface Development", "Intersection of Solids", "Conic Sections"]],
        ["CAD and Architectural Drawing", ["Computer-Aided Drafting", "Building Plans", "Detail Drawings", "Presentation Drawings"]],
      ],
    },
    {
      name: "Building and Construction",
      strands: [
        ["Construction Materials", ["Building Stones", "Cement and Concrete", "Timber and Steel", "Material Testing"]],
        ["Wall and Floor Construction", ["Setting Out", "Foundations", "Wall Construction", "Floor and Finishes"]],
        ["Roofing and Formwork", ["Roof Trusses", "Roof Coverings", "Formwork and Shuttering", "Scaffolding"]],
        ["Plumbing and Sanitary Works", ["Water Supply", "Drainage Systems", "Sanitary Fittings", "Maintenance"]],
        ["Measurement and Costing", ["Taking Off Quantities", "Bill of Quantities", "Cost Estimation", "Project Planning"]],
      ],
    },
    {
      name: "Woodwork",
      strands: [
        ["Workshop Safety and Tools", ["Workshop Safety", "Hand Tools", "Power Tools", "Tool Maintenance"]],
        ["Timber Technology", ["Structure of Timber", "Timber Defects", "Seasoning", "Timber Preservation"]],
        ["Joints and Framing", ["Wood Joints", "Frames and Carcasses", "Doors and Windows", "Roof Framing"]],
        ["Furniture Making", ["Furniture Design", "Carcase Construction", "Upholstery Basics", "Assembly and Finishing"]],
        ["Finishing and Project Work", ["Surface Preparation", "Stains and Varnishes", "Project Planning", "Costing and Evaluation"]],
      ],
    },
    {
      name: "Metalwork",
      strands: [
        ["Workshop Technology", ["Safety Practice", "Measuring and Marking Out", "Bench Tools", "Machine Tools"]],
        ["Benchwork and Fitting", ["Filing", "Sawing", "Drilling", "Tapping and Reaming"]],
        ["Welding and Fabrication", ["Arc Welding", "Gas Welding", "Brazing and Soldering", "Fabrication Techniques"]],
        ["Sheet Metal Work", ["Sheet Metal Tools", "Cutting and Bending", "Folding and Seaming", "Riveting"]],
        ["Machining and Forging", ["Lathe Operations", "Milling Basics", "Forging", "Heat Treatment"]],
      ],
    },
    {
      name: "Power Mechanics",
      strands: [
        ["Engine Systems", ["Engine Construction", "Fuel Systems", "Cooling and Lubrication", "Exhaust Systems"]],
        ["Transmission and Steering", ["Clutches", "Gearboxes", "Drive Shafts and Axles", "Steering Systems"]],
        ["Electrical and Ignition Systems", ["Battery and Charging", "Starting Systems", "Ignition Systems", "Lighting Systems"]],
        ["Vehicle Body and Chassis", ["Chassis Construction", "Suspension Systems", "Braking Systems", "Body Repair Basics"]],
        ["Workshop Practice and Diagnosis", ["Service Procedures", "Fault Diagnosis", "Preventive Maintenance", "Costing and Records"]],
      ],
    },
    {
      name: "Aviation Technology",
      strands: [
        ["Aviation Safety and Regulations", ["Aviation Law", "Airport Safety", "Human Factors", "Emergency Procedures"]],
        ["Aerodynamics and Flight Principles", ["Principles of Flight", "Aircraft Stability and Control", "Flight Performance", "Meteorology"]],
        ["Aircraft Power Plants", ["Piston Engines", "Turbine Engines", "Propellers", "Engine Maintenance"]],
        ["Aircraft Systems and Instruments", ["Hydraulic and Pneumatic Systems", "Electrical Systems", "Flight Instruments", "Navigation Basics"]],
        ["Workshop Practice and Inspection", ["Aircraft Materials", "Hand Tools", "Inspection Procedures", "Maintenance Records"]],
      ],
    },
  ]),

  SOCIAL_SCIENCES: toSeniorAreas([
    {
      name: "Geography",
      strands: [
        ["Physical Geography", ["Earth's Structure", "Weather and Climate", "Geomorphology", "Hydrology"]],
        ["Human Geography", ["Population Studies", "Settlement Patterns", "Economic Activities", "Urbanisation"]],
        ["Regional Geography", ["Kenya and East Africa", "Africa", "World Regions", "Regional Development"]],
        ["Map Work and Fieldwork", ["Map Reading", "Statistical Mapping", "Fieldwork Methods", "Geographical Inquiry"]],
        ["Environmental Management", ["Conservation", "Disaster Management", "Sustainable Development", "Geographic Information Systems"]],
      ],
    },
    {
      name: "History",
      strands: [
        ["African History", ["Early Societies", "Colonialism in Africa", "Nationalism and Independence", "Post-Independence Africa"]],
        ["World History", ["Ancient Civilisations", "Industrial Revolution", "World Wars", "Contemporary World"]],
        ["Kenyan History", ["Pre-Colonial Kenya", "Colonial Administration", "Struggle for Independence", "Kenya Since Independence"]],
        ["Historical Sources and Methods", ["Primary and Secondary Sources", "Oral Tradition", "Archaeology", "Historical Writing"]],
        ["Contemporary Issues", ["Globalisation", "Human Rights", "Regional Cooperation", "Technology and Society"]],
      ],
    },
    {
      name: "Economics",
      strands: [
        ["Microeconomics", ["Demand and Supply", "Elasticity", "Consumer Theory", "Market Structures"]],
        ["Macroeconomics", ["National Income", "Inflation and Unemployment", "Fiscal Policy", "Monetary Policy"]],
        ["Development Economics", ["Growth and Development", "Poverty and Inequality", "Human Capital", "Sustainable Development"]],
        ["International Economics", ["International Trade", "Balance of Payments", "Exchange Rates", "Regional Integration"]],
        ["Economic Data and Analysis", ["Economic Indicators", "Data Interpretation", "Economic Planning", "Research and Modelling"]],
      ],
    },
    {
      name: "Business Studies",
      strands: [
        ["Business Foundations", ["Forms of Business Ownership", "Business Environment", "Business Ethics", "Social Responsibility"]],
        ["Accounting", ["Double Entry", "Financial Statements", "Cost Accounting", "Analysis of Accounts"]],
        ["Marketing and Sales", ["Market Research", "Product and Pricing", "Promotion and Distribution", "Digital Marketing"]],
        ["Finance and Banking", ["Sources of Finance", "Banking Services", "Investment", "Risk Management"]],
        ["Entrepreneurship", ["Business Planning", "Innovation", "Business Law", "Starting a Venture"]],
      ],
    },
    {
      name: "Literature in English",
      strands: [
        ["Prose and Fiction", ["Novel Analysis", "Short Stories", "Character and Theme", "Narrative Techniques"]],
        ["Poetry", ["Poetic Devices", "Themes and Tone", "Form and Structure", "Poetry Appreciation"]],
        ["Drama", ["Dramatic Techniques", "Characterisation", "Plot and Conflict", "Performance and Staging"]],
        ["Oral Literature", ["Folktales", "Proverbs and Riddles", "Oral Poetry", "Cultural Context"]],
        ["Literary Appreciation and Criticism", ["Critical Perspectives", "Comparative Literature", "Essay Writing", "Research in Literature"]],
      ],
    },
    {
      name: "Fasihi ya Kiswahili",
      strands: [
        ["Nadharia za Fasihi", ["Dhana ya Fasihi", "Fasihi na Jamii", "Mihimili ya Uchambuzi", "Uhakiki wa Kisasa"]],
        ["Riwaya", ["Dhamira na Maudhui", "Wahusika", "Fani na Miundo", "Uchambuzi wa Riwaya"]],
        ["Tamthilia", ["Mfumo wa Tamthilia", "Migogoro", "Wahusika", "Uigizaji na Uongozaji"]],
        ["Ushairi", ["Mizani na Vina", "Lugha ya Kushairi", "Maudhui ya Ushairi", "Uchambuzi wa Mashairi"]],
        ["Hadithi Fupi na Fasihi Simulizi", ["Hadithi Fupi", "Ngano", "Methali na Vitendawili", "Fasihi Simulizi katika Jamii"]],
      ],
    },
    {
      name: "Religious Studies",
      strands: [
        ["Christian Religious Education", ["Scripture Studies", "Christian Ethics", "Church History", "Contemporary Issues"]],
        ["Islamic Religious Education", ["Quran and Hadith", "Islamic Jurisprudence", "Islamic History", "Muslim Ethics"]],
        ["Hindu Religious Education", ["Hindu Scriptures", "Hindu Philosophy", "Hindu Ethics", "Contemporary Issues"]],
        ["Comparative Religion", ["Major World Religions", "Interfaith Dialogue", "Religious Tolerance", "Religion and Society"]],
      ],
    },
    {
      name: "French",
      strands: [
        ["Listening and Speaking", ["Pronunciation", "Everyday Conversation", "Listening Comprehension", "Oral Presentation"]],
        ["Reading and Comprehension", ["Reading Aloud", "Vocabulary Building", "Comprehension Strategies", "Francophone Texts"]],
        ["Writing", ["Sentence Construction", "Guided Writing", "Creative Writing", "Formal Correspondence"]],
        ["Grammar and Vocabulary", ["Verbs and Tenses", "Grammar Structures", "Word Formation", "Idiomatic Expressions"]],
        ["Francophone Culture", ["French-Speaking Countries", "Customs and Traditions", "Literature and Media", "Cultural Comparisons"]],
      ],
    },
    {
      name: "Arabic",
      strands: [
        ["Listening and Speaking", ["Pronunciation", "Everyday Conversation", "Listening Comprehension", "Oral Presentation"]],
        ["Reading and Comprehension", ["Reading Aloud", "Vocabulary Building", "Comprehension Strategies", "Arabic Texts"]],
        ["Writing", ["Arabic Script", "Sentence Construction", "Guided Writing", "Creative Writing"]],
        ["Grammar", ["Nouns and Verbs", "Sentence Structure", "Tenses", "Morphology and Syntax"]],
        ["Arabic Culture and Literature", ["Arab World", "Customs and Traditions", "Literature and Media", "Cultural Comparisons"]],
      ],
    },
  ]),

  ARTS_SPORTS_SCIENCE: toSeniorAreas([
    {
      name: "Sports Science",
      strands: [
        ["Human Anatomy and Physiology", ["Skeletal and Muscular Systems", "Cardiovascular System", "Respiratory System", "Energy Systems"]],
        ["Exercise Physiology", ["Fitness Components", "Training Principles", "Recovery and Adaptation", "Exercise Testing"]],
        ["Sports Biomechanics", ["Motion Analysis", "Force and Levers", "Technique Analysis", "Equipment and Technology"]],
        ["Sports Psychology", ["Motivation", "Mental Skills", "Team Dynamics", "Performance Under Pressure"]],
        ["Sports Nutrition and First Aid", ["Athlete Nutrition", "Hydration", "Injury Management", "Emergency Response"]],
        ["Sports Management", ["Event Organisation", "Sports Marketing", "Coaching and Officiating", "Sports Ethics"]],
      ],
    },
    {
      name: "Music",
      strands: [
        ["Music Theory and Rudiments", ["Notation", "Scales and Intervals", "Chords and Harmony", "Rhythm and Meter"]],
        ["Instrument Performance", ["Keyboard Skills", "String Instruments", "Wind Instruments", "Ensemble Playing"]],
        ["Vocal Performance", ["Vocal Technique", "Choral Singing", "Repertoire", "Performance Skills"]],
        ["African and World Music", ["African Traditional Music", "Kenyan Folk Music", "Western Music History", "World Music Traditions"]],
        ["Music Technology and Composition", ["Composition", "Arrangement", "Digital Audio Workstations", "Recording and Production"]],
      ],
    },
    {
      name: "Dance",
      strands: [
        ["Dance Techniques", ["Contemporary Dance", "African Dance", "Classical Dance", "Body Conditioning"]],
        ["Choreography", ["Movement Composition", "Spatial Design", "Music and Rhythm", "Group Choreography"]],
        ["Dance History and Appreciation", ["Dance in Society", "Kenyan Dance Traditions", "World Dance Forms", "Dance Criticism"]],
        ["Healthy Dance Practice", ["Warm-Up and Cool-Down", "Injury Prevention", "Nutrition and Rest", "Body Awareness"]],
        ["Performance and Production", ["Stage Performance", "Costume and Set", "Lighting and Sound", "Portfolio and Showcase"]],
      ],
    },
    {
      name: "Drama and Film",
      strands: [
        ["Acting and Performance", ["Voice and Speech", "Movement", "Character Development", "Improvisation"]],
        ["Scriptwriting for Stage and Screen", ["Story Structure", "Dialogue", "Adaptation", "Script Editing"]],
        ["Film Production and Editing", ["Cinematography", "Sound Recording", "Editing", "Production Management"]],
        ["Theatre History and Appreciation", ["African Theatre", "World Theatre", "Kenyan Film", "Critical Appreciation"]],
        ["Directing and Stagecraft", ["Directing", "Set Design", "Lighting and Sound", "Stage Management"]],
      ],
    },
    {
      name: "Fine Art",
      strands: [
        ["Drawing", ["Observational Drawing", "Perspective", "Life Drawing", "Experimental Drawing"]],
        ["Painting", ["Colour Theory", "Painting Techniques", "Watercolour and Acrylics", "Mixed Media"]],
        ["Sculpture and Ceramics", ["Clay Work", "Carving", "Construction", "Glazing and Finishing"]],
        ["Printmaking", ["Relief Printing", "Screen Printing", "Monoprinting", "Print Portfolios"]],
        ["Art History and Appreciation", ["African Art", "World Art Movements", "Art Criticism", "Curating and Exhibition"]],
        ["Portfolio Development", ["Sketchbook Practice", "Theme Development", "Artist Statement", "Exhibition Presentation"]],
      ],
    },
    {
      name: "Graphic Design",
      strands: [
        ["Design Principles and Typography", ["Elements of Design", "Layout and Composition", "Typography", "Colour in Design"]],
        ["Digital Illustration", ["Vector Graphics", "Raster Graphics", "Character and Icon Design", "Visual Storytelling"]],
        ["Branding and Advertising", ["Brand Identity", "Logo Design", "Advertising Campaigns", "Packaging Design"]],
        ["Web and User Interface Design", ["User Experience Basics", "Wireframing", "Interface Design", "Responsive Design"]],
        ["Print Production", ["Prepress", "Print Processes", "Portfolio Preparation", "Client Presentation"]],
      ],
    },
    {
      name: "Photography",
      strands: [
        ["Camera Operation and Optics", ["Camera Types", "Exposure", "Lenses and Focal Length", "Focus and Depth of Field"]],
        ["Composition and Lighting", ["Framing and Composition", "Natural Light", "Studio Lighting", "Colour and Tone"]],
        ["Photographic Editing", ["Image Management", "Basic Retouching", "Colour Grading", "Ethical Editing"]],
        ["Documentary and Studio Photography", ["Photojournalism", "Portrait Photography", "Product and Fashion", "Event Photography"]],
        ["Visual Storytelling and Ethics", ["Photo Essays", "Visual Narrative", "Consent and Copyright", "Portfolio and Exhibition"]],
      ],
    },
    {
      name: "Fashion Design",
      strands: [
        ["Design and Sketching", ["Fashion Illustration", "Technical Drawing", "Design Research", "Colour and Trend"]],
        ["Garment Construction", ["Sewing Techniques", "Garment Assembly", "Fitting and Alteration", "Quality Finishing"]],
        ["Textiles and Fibres", ["Natural Fibres", "Synthetic Fibres", "Fabric Properties", "Sustainable Textiles"]],
        ["Pattern Making", ["Body Measurements", "Basic Blocks", "Pattern Drafting", "Pattern Grading"]],
        ["Fashion Business", ["Costing and Pricing", "Branding and Marketing", "Fashion Showcase", "Entrepreneurship"]],
      ],
    },
  ]),
};

const SENIOR_GRADES = ["10", "11", "12"];

const SENIOR_CURRICULUM = SENIOR_GRADES.flatMap((grade) => [
  ...SENIOR_CORE_SUBJECTS.map((area) => ({ ...area, grade, pathway: null })),
  ...Object.entries(SENIOR_PATHWAY_SUBJECTS).flatMap(([pathway, areas]) =>
    areas.map((area) => ({ ...area, grade, pathway }))
  ),
]);

const canonicalAreaName = (grade, name) => {
  if (name === "Kiswahili") return "Kiswahili / KSL";
  if (["7", "8", "9"].includes(grade)) {
    if (name === "Pre-Technical and Pre-Career Education") return "Pre-Technical Studies";
    if (name === "Agriculture and Nutrition") return "Agriculture & Nutrition";
    if (name === "Creative Arts and Sports") return "Creative Arts & Sports";
  }
  return name;
};

export const CBC_LEGACY_NAME_ALIASES = {
  "Kiswahili / KSL": ["Kiswahili"],
  "Pre-Technical Studies": ["Pre-Technical and Pre-Career Education"],
};

export const CBC_CURRICULUM = [
  ...PRE_PRIMARY_CURRICULUM,
  ...LOWER_PRIMARY_CURRICULUM,
  ...UPPER_AND_JUNIOR_CURRICULUM,
  ...SENIOR_CURRICULUM,
].map((area) => {
  const grade = normalizeGrade(area.grade);
  const level = bandForGrade(grade)?.key ?? null;
  return {
    ...area,
    name: canonicalAreaName(grade, area.name),
    grade,
    level,
    pathway: level === "SENIOR_SCHOOL" ? normalizePathway(area.pathway) : null,
  };
});
