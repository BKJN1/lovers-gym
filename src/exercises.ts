import type { Equipment, Exercise, Limit } from './types'

/*
 * Библиотека упражнений. id не менять — на них ссылается история.
 * img — папка картинок в public/ex/ (из открытой базы free-exercise-db; происхождение фото
 * автор базы не знает, поэтому для публикации приложения их стоит заменить).
 * role — «слот» в шаблонах планов: генератор берёт первое доступное упражнение роли.
 * stress — что нагружает (для ограничений: колени/спина/плечи).
 */
type Def = Omit<Exercise, 'lower' | 'compound'> & { lower?: boolean; compound?: boolean }

const D: Def[] = [
  // ——— Ноги: присед/квадрицепс ———
  { id: 'squat', name: 'Присед со штангой', group: 'legs', role: 'squat', equipment: 'barbell', img: 'Barbell_Squat', stress: ['knee', 'back'], lower: true, compound: true,
    cues: ['Штанга на верху трапеций, хват чуть шире плеч', 'Стопы на ширине плеч, носки слегка наружу', 'Таз назад и вниз, колени идут по линии носков', 'Спина ровная, взгляд вперёд; вставай, толкая пол всей стопой'],
    mistakes: ['Колени заваливаются внутрь', 'Округление поясницы внизу', 'Отрыв пяток'] },
  { id: 'leg_press', name: 'Жим ногами', group: 'legs', role: 'squat', equipment: 'machine', img: 'Leg_Press', stress: ['knee'], lower: true, compound: true,
    cues: ['Поясница и таз плотно прижаты к спинке', 'Стопы на ширине плеч в середине платформы', 'Опускай до угла ~90° в коленях', 'Выжимай пятками, не выпрямляй колени до щелчка'],
    mistakes: ['Таз отрывается от сиденья внизу', 'Колени сводятся внутрь'] },
  { id: 'hack_squat', name: 'Гакк-присед в тренажёре', group: 'legs', role: 'squat', equipment: 'machine', img: 'Hack_Squat', stress: ['knee'], lower: true, compound: true,
    cues: ['Спина и плечи прижаты к упорам', 'Стопы чуть впереди центра платформы', 'Опускайся медленно до параллели и ниже', 'Вставай за счёт ног, не выпрямляя колени полностью'],
    mistakes: ['Слишком быстрый спуск', 'Пятки отрываются'] },
  { id: 'goblet_squat', name: 'Гоблет-присед с гантелью', group: 'legs', role: 'squat', equipment: 'dumbbell', img: 'Goblet_Squat', stress: ['knee'], lower: true, compound: true,
    cues: ['Держи гантель у груди вертикально', 'Стопы чуть шире плеч', 'Садись между коленями, корпус прямой', 'Локти внутри коленей внизу'],
    mistakes: ['Корпус сильно наклоняется вперёд', 'Неполная амплитуда'] },
  { id: 'split_squat', name: 'Болгарские выпады с гантелями', group: 'legs', role: 'unilateral', equipment: 'dumbbell', img: 'Split_Squat_with_Dumbbells', stress: ['knee'], lower: true, compound: true,
    cues: ['Задняя нога на скамье или на носке позади', 'Опускайся вертикально вниз', 'Колено передней ноги над стопой', 'Чуть наклони корпус — больше нагрузки на ягодицы'],
    mistakes: ['Слишком короткий шаг', 'Толчок задней ногой'] },
  { id: 'lunge', name: 'Выпады с гантелями', group: 'legs', role: 'unilateral', equipment: 'dumbbell', img: 'Dumbbell_Lunges', stress: ['knee'], lower: true, compound: true,
    cues: ['Длинный шаг вперёд', 'Оба колена сгибаются примерно до 90°', 'Корпус ровный, гантели вдоль тела', 'Возвращайся толчком передней пятки'],
    mistakes: ['Колено передней ноги уходит внутрь', 'Удар задним коленом об пол'] },
  { id: 'step_up', name: 'Зашагивания на платформу', group: 'legs', role: 'unilateral', equipment: 'dumbbell', img: 'Dumbbell_Step_Ups', stress: ['knee'], lower: true, compound: true,
    cues: ['Вся стопа на платформе', 'Поднимайся за счёт передней ноги', 'Медленно опускайся обратно'],
    mistakes: ['Отталкивание нижней ногой'] },
  { id: 'leg_ext', name: 'Разгибание ног в тренажёре', group: 'legs', role: 'quad_iso', equipment: 'machine', img: 'Leg_Extensions', stress: ['knee'], lower: true, compound: false,
    cues: ['Ось тренажёра на уровне колена', 'Валик над голеностопом', 'Разгибай до прямых ног, пауза 1 с', 'Опускай медленно'],
    mistakes: ['Рывки весом', 'Таз отрывается от сиденья'] },

  // ——— Задняя цепь ———
  { id: 'rdl', name: 'Румынская тяга', group: 'legs', role: 'hinge', equipment: 'barbell', img: 'Romanian_Deadlift', stress: ['back'], lower: true, compound: true,
    cues: ['Колени чуть согнуты и не меняют угол', 'Таз уводи назад, гриф скользит по бёдрам', 'Спина ровная, опускай до натяжения задней поверхности', 'Вставай, толкая таз вперёд'],
    mistakes: ['Округление спины', 'Превращение в присед'] },
  { id: 'db_rdl', name: 'Румынская тяга с гантелями', group: 'legs', role: 'hinge', equipment: 'dumbbell', img: 'Stiff-Legged_Dumbbell_Deadlift', stress: ['back'], lower: true, compound: true,
    cues: ['Гантели перед бёдрами', 'Таз назад, колени слегка согнуты', 'Спина ровная, гантели близко к ногам', 'Сжимай ягодицы наверху'],
    mistakes: ['Округление спины', 'Гантели уходят далеко от ног'] },
  { id: 'deadlift', name: 'Становая тяга', group: 'back', role: 'hinge', equipment: 'barbell', img: 'Barbell_Deadlift', stress: ['back'], lower: true, compound: true,
    cues: ['Гриф над серединой стопы', 'Спина ровная, плечи над грифом', 'Тяни, толкая пол ногами, гриф по ногам', 'Наверху выпрямись, не откидываясь назад'],
    mistakes: ['Круглая спина', 'Гриф далеко от ног', 'Рывок со старта'] },
  { id: 'hyperext', name: 'Гиперэкстензия', group: 'legs', role: 'glute_iso', equipment: 'bodyweight', img: 'Hyperextensions_Back_Extensions', stress: [], lower: true, compound: false,
    cues: ['Валик под тазовыми костями', 'Опускайся, сгибаясь в тазу', 'Поднимайся до прямой линии, без переразгибания', 'Для ягодиц — округли верх спины и сжимай ягодицы'],
    mistakes: ['Переразгибание поясницы наверху'] },
  { id: 'leg_curl', name: 'Сгибание ног лёжа', group: 'legs', role: 'ham_iso', equipment: 'machine', img: 'Lying_Leg_Curls', stress: [], lower: true, compound: false,
    cues: ['Ось на уровне колена, валик над пятками', 'Таз прижат к скамье', 'Сгибай до конца, пауза', 'Опускай медленно'],
    mistakes: ['Таз поднимается', 'Неполная амплитуда'] },
  { id: 'seated_leg_curl', name: 'Сгибание ног сидя', group: 'legs', role: 'ham_iso', equipment: 'machine', img: 'Seated_Leg_Curl', stress: [], lower: true, compound: false,
    cues: ['Зафиксируй бёдра верхним валиком', 'Сгибай ноги до упора', 'Медленно возвращай'],
    mistakes: ['Рывки', 'Короткая амплитуда'] },

  // ——— Ягодицы ———
  { id: 'hip_thrust', name: 'Ягодичный мост со штангой', group: 'glutes', role: 'glute', equipment: 'barbell', img: 'Barbell_Hip_Thrust', stress: [], lower: true, compound: true,
    cues: ['Лопатки на краю скамьи, гриф на сгибе таза (с подушкой)', 'Стопы так, чтобы голени были вертикальны наверху', 'Подбородок к груди, толкай таз вверх пятками', 'Наверху сожми ягодицы на 1–2 с'],
    mistakes: ['Прогиб в пояснице вместо разгибания таза', 'Стопы слишком далеко'] },
  { id: 'glute_bridge', name: 'Ягодичный мост с пола', group: 'glutes', role: 'glute', equipment: 'barbell', img: 'Barbell_Glute_Bridge', stress: [], lower: true, compound: true,
    cues: ['Лёжа на спине, штанга на тазу', 'Пятки близко к ягодицам', 'Поднимай таз до прямой линии колени—плечи', 'Пауза наверху'],
    mistakes: ['Толчок носками', 'Прогиб поясницы'] },
  { id: 'cable_kickback', name: 'Отведение ноги назад в кроссовере', group: 'glutes', role: 'glute_iso', equipment: 'cable', img: 'One-Legged_Cable_Kickback', stress: [], lower: true, compound: false,
    cues: ['Манжета на голеностопе, держись за стойку', 'Корпус слегка наклонён, пресс напряжён', 'Отводи ногу назад-вверх за счёт ягодицы', 'Не прогибайся в пояснице'],
    mistakes: ['Махи с инерцией', 'Прогиб в пояснице'] },
  { id: 'abductor', name: 'Разведение ног в тренажёре', group: 'glutes', role: 'glute_iso', equipment: 'machine', img: 'Thigh_Abductor', stress: [], lower: true, compound: false,
    cues: ['Сядь глубоко, спина прижата (или наклонись вперёд — больше ягодиц)', 'Разводи ноги до упора', 'Пауза и медленно своди'],
    mistakes: ['Рывки', 'Слишком большой вес и маленькая амплитуда'] },
  { id: 'adductor', name: 'Сведение ног в тренажёре', group: 'legs', role: 'glute_iso', equipment: 'machine', img: 'Thigh_Adductor', stress: [], lower: true, compound: false,
    cues: ['Спина прижата', 'Своди ноги плавно', 'Медленно разводи до растяжения'],
    mistakes: ['Бросать вес в конце'] },

  // ——— Икры ———
  { id: 'calf', name: 'Подъём на носки стоя', group: 'legs', role: 'calf', equipment: 'machine', img: 'Smith_Machine_Calf_Raise', stress: [], lower: true, compound: false,
    cues: ['Носки на краю платформы', 'Опускай пятки до растяжения', 'Поднимайся максимально высоко, пауза', 'Колени прямые'],
    mistakes: ['Пружинить без паузы', 'Короткая амплитуда'] },
  { id: 'seated_calf', name: 'Подъём на носки сидя', group: 'legs', role: 'calf', equipment: 'machine', img: 'Seated_Calf_Raise', stress: [], lower: true, compound: false,
    cues: ['Валик на бёдрах над коленями', 'Полная амплитуда вниз-вверх', 'Пауза наверху'],
    mistakes: ['Рывки'] },

  // ——— Грудь ———
  { id: 'bench', name: 'Жим штанги лёжа', group: 'chest', role: 'hpush', equipment: 'barbell', img: 'Barbell_Bench_Press_-_Medium_Grip', stress: ['shoulder'], compound: true,
    cues: ['Лопатки сведены и опущены, стопы упираются в пол', 'Хват чуть шире плеч', 'Опускай гриф к низу груди, локти ~45° к телу', 'Выжимай вверх и чуть к голове'],
    mistakes: ['Локти разведены в стороны на 90°', 'Отбив от груди', 'Отрыв таза'] },
  { id: 'db_bench', name: 'Жим гантелей лёжа', group: 'chest', role: 'hpush', equipment: 'dumbbell', img: 'Dumbbell_Bench_Press', stress: ['shoulder'], compound: true,
    cues: ['Лопатки сведены', 'Гантели над грудью, локти ~45°', 'Опускай до растяжения груди', 'Выжимай, сводя гантели над грудью'],
    mistakes: ['Слишком глубоко с болью в плече', 'Гантели «гуляют»'] },
  { id: 'machine_press', name: 'Жим в тренажёре на грудь', group: 'chest', role: 'hpush', equipment: 'machine', img: 'Leverage_Chest_Press', stress: ['shoulder'], compound: true,
    cues: ['Рукояти на уровне середины груди', 'Лопатки прижаты к спинке', 'Выжимай, не выпрямляя локти до щелчка'],
    mistakes: ['Плечи поднимаются к ушам'] },
  { id: 'pushup', name: 'Отжимания', group: 'chest', role: 'hpush', equipment: 'bodyweight', img: 'Pushups', stress: ['shoulder'], compound: true,
    cues: ['Тело — прямая линия от головы до пяток', 'Руки чуть шире плеч', 'Опускайся грудью почти до пола', 'Локти ~45° к телу'],
    mistakes: ['Провисание таза', 'Неполная амплитуда'] },
  { id: 'incline_db', name: 'Жим гантелей на наклонной', group: 'chest', role: 'ipush', equipment: 'dumbbell', img: 'Incline_Dumbbell_Press', stress: ['shoulder'], compound: true,
    cues: ['Скамья под 30°', 'Лопатки сведены, гантели над верхом груди', 'Опускай до растяжения, локти ~45°', 'Выжимай вверх'],
    mistakes: ['Слишком крутой угол — работают плечи'] },
  { id: 'incline_bench', name: 'Жим штанги на наклонной', group: 'chest', role: 'ipush', equipment: 'barbell', img: 'Barbell_Incline_Bench_Press_-_Medium_Grip', stress: ['shoulder'], compound: true,
    cues: ['Скамья 30°', 'Гриф опускай к верху груди', 'Лопатки сведены, стопы в полу'],
    mistakes: ['Отбив от груди'] },
  { id: 'machine_incline', name: 'Жим в тренажёре на наклонной', group: 'chest', role: 'ipush', equipment: 'machine', img: 'Leverage_Incline_Chest_Press', stress: ['shoulder'], compound: true,
    cues: ['Рукояти на уровне верха груди', 'Спина прижата', 'Плавно выжимай и возвращай'],
    mistakes: ['Рывки'] },
  { id: 'butterfly', name: 'Сведение рук в тренажёре (бабочка)', group: 'chest', role: 'chest_iso', equipment: 'machine', img: 'Butterfly', stress: [], compound: false,
    cues: ['Локти чуть согнуты и зафиксированы', 'Своди руки перед грудью, пауза', 'Медленно разводи до растяжения'],
    mistakes: ['Сгибание локтей как в жиме'] },
  { id: 'db_fly', name: 'Разводка гантелей лёжа', group: 'chest', role: 'chest_iso', equipment: 'dumbbell', img: 'Dumbbell_Flyes', stress: ['shoulder'], compound: false,
    cues: ['Локти чуть согнуты', 'Разводи по дуге до растяжения груди', 'Своди над грудью'],
    mistakes: ['Слишком низко с болью в плече'] },
  { id: 'cable_cross', name: 'Сведение в кроссовере', group: 'chest', role: 'chest_iso', equipment: 'cable', img: 'Cable_Crossover', stress: [], compound: false,
    cues: ['Шаг вперёд, корпус слегка наклонён', 'Локти чуть согнуты', 'Своди руки перед собой по дуге'],
    mistakes: ['Работа корпусом'] },

  // ——— Спина ———
  { id: 'row', name: 'Тяга штанги в наклоне', group: 'back', role: 'hpull', equipment: 'barbell', img: 'Bent_Over_Barbell_Row', stress: ['back'], compound: true,
    cues: ['Наклон ~45°, спина ровная, колени согнуты', 'Тяни гриф к низу живота', 'Своди лопатки наверху', 'Опускай под контролем'],
    mistakes: ['Округление спины', 'Раскачка корпусом'] },
  { id: 'cable_row', name: 'Тяга горизонтального блока', group: 'back', role: 'hpull', equipment: 'cable', img: 'Seated_Cable_Rows', stress: [], compound: true,
    cues: ['Спина ровная, грудь вперёд', 'Тяни рукоять к животу, локти вдоль тела', 'Своди лопатки, пауза', 'Возвращай с растяжением'],
    mistakes: ['Раскачка корпусом назад'] },
  { id: 'db_row', name: 'Тяга гантели одной рукой', group: 'back', role: 'hpull', equipment: 'dumbbell', img: 'One-Arm_Dumbbell_Row', stress: [], compound: true,
    cues: ['Рука и колено на скамье, спина параллельна полу', 'Тяни гантель к поясу', 'Локоть идёт вдоль тела назад'],
    mistakes: ['Скручивание корпуса', 'Тяга бицепсом'] },
  { id: 'tbar_row', name: 'Тяга Т-грифа', group: 'back', role: 'hpull', equipment: 'machine', img: 'Lying_T-Bar_Row', stress: [], compound: true,
    cues: ['Грудь на упоре', 'Тяни рукояти к животу', 'Своди лопатки наверху'],
    mistakes: ['Отрыв груди от упора'] },
  { id: 'lat_pulldown', name: 'Тяга верхнего блока', group: 'back', role: 'vpull', equipment: 'cable', img: 'Full_Range-Of-Motion_Lat_Pulldown', stress: [], compound: true,
    cues: ['Хват чуть шире плеч, бёдра зафиксированы', 'Сначала опусти плечи, потом тяни локти вниз', 'Гриф к верху груди, лёгкий наклон назад', 'Вверх — до полного растяжения'],
    mistakes: ['Тяга за голову', 'Сильная раскачка'] },
  { id: 'close_pulldown', name: 'Тяга верхнего блока узким хватом', group: 'back', role: 'vpull', equipment: 'cable', img: 'V-Bar_Pulldown', stress: [], compound: true,
    cues: ['V-рукоять', 'Тяни к верху груди, локти вниз-назад', 'Полное растяжение наверху'],
    mistakes: ['Раскачка'] },
  { id: 'pullup', name: 'Подтягивания', group: 'back', role: 'vpull', equipment: 'bodyweight', img: 'Pullups', stress: [], compound: true,
    cues: ['Хват чуть шире плеч', 'Начни с опускания лопаток', 'Подтягивайся до подбородка над перекладиной', 'Опускайся до прямых рук'],
    mistakes: ['Рывки ногами', 'Неполная амплитуда'] },

  // ——— Плечи ———
  { id: 'ohp', name: 'Жим штанги стоя', group: 'shoulders', role: 'vpush', equipment: 'barbell', img: 'Standing_Military_Press', stress: ['shoulder', 'back'], compound: true,
    cues: ['Гриф на груди, хват чуть шире плеч', 'Ягодицы и пресс напряжены', 'Выжимай вертикально, голову чуть назад', 'Наверху голова «в окно» между руками'],
    mistakes: ['Прогиб в пояснице', 'Жим ногами'] },
  { id: 'db_press', name: 'Жим гантелей сидя', group: 'shoulders', role: 'vpush', equipment: 'dumbbell', img: 'Dumbbell_Shoulder_Press', stress: ['shoulder'], compound: true,
    cues: ['Спинка почти вертикально', 'Гантели на уровне ушей', 'Выжимай вверх, не стукая гантели'],
    mistakes: ['Сильный прогиб спины'] },
  { id: 'machine_shoulder', name: 'Жим в тренажёре на плечи', group: 'shoulders', role: 'vpush', equipment: 'machine', img: 'Leverage_Shoulder_Press', stress: ['shoulder'], compound: true,
    cues: ['Рукояти на уровне плеч', 'Спина прижата', 'Выжимай плавно'],
    mistakes: ['Плечи к ушам'] },
  { id: 'lateral', name: 'Махи гантелями в стороны', group: 'shoulders', role: 'lateral', equipment: 'dumbbell', img: 'Side_Lateral_Raise', stress: [], compound: false,
    cues: ['Лёгкий наклон вперёд, локти чуть согнуты', 'Поднимай в стороны до уровня плеч', 'Веди локтями, кисти не выше локтей', 'Опускай медленно'],
    mistakes: ['Раскачка корпусом', 'Подъём плеч к ушам'] },
  { id: 'cable_lateral', name: 'Махи в сторону на блоке', group: 'shoulders', role: 'lateral', equipment: 'cable', img: 'Cable_Seated_Lateral_Raise', stress: [], compound: false,
    cues: ['Нижний блок, рукоять в дальней руке', 'Поднимай в сторону до уровня плеча', 'Медленно опускай'],
    mistakes: ['Рывки корпусом'] },
  { id: 'face_pull', name: 'Тяга к лицу на блоке', group: 'shoulders', role: 'rear', equipment: 'cable', img: 'Face_Pull', stress: [], compound: false,
    cues: ['Канат на уровне лица', 'Тяни к лицу, разводя концы каната', 'Локти высоко, своди лопатки'],
    mistakes: ['Тяга к груди с опущенными локтями'] },
  { id: 'reverse_fly', name: 'Разведение гантелей в наклоне', group: 'shoulders', role: 'rear', equipment: 'dumbbell', img: 'Reverse_Flyes', stress: [], compound: false,
    cues: ['Наклон почти параллельно полу', 'Разводи руки в стороны, локти чуть согнуты', 'Пауза наверху'],
    mistakes: ['Сведение лопаток вместо работы задней дельты', 'Раскачка'] },

  // ——— Руки ———
  { id: 'curl', name: 'Сгибания на бицепс с гантелями', group: 'arms', role: 'biceps', equipment: 'dumbbell', img: 'Dumbbell_Bicep_Curl', stress: [], compound: false,
    cues: ['Локти прижаты к корпусу', 'Сгибай, разворачивая ладони вверх', 'Медленно опускай до прямых рук'],
    mistakes: ['Раскачка корпусом', 'Локти уходят вперёд'] },
  { id: 'hammer', name: 'Молотки с гантелями', group: 'arms', role: 'biceps', equipment: 'dumbbell', img: 'Hammer_Curls', stress: [], compound: false,
    cues: ['Ладони смотрят друг на друга', 'Локти неподвижны', 'Полная амплитуда'],
    mistakes: ['Читинг корпусом'] },
  { id: 'preacher', name: 'Сгибания на скамье Скотта', group: 'arms', role: 'biceps', equipment: 'barbell', img: 'Preacher_Curl', stress: [], compound: false,
    cues: ['Подмышки плотно на краю подушки', 'Опускай почти до прямых рук', 'Сгибай без отрыва локтей'],
    mistakes: ['Бросать вес внизу'] },
  { id: 'triceps_pushdown', name: 'Разгибания на трицепс на блоке', group: 'arms', role: 'triceps', equipment: 'cable', img: 'Triceps_Pushdown', stress: [], compound: false,
    cues: ['Локти прижаты к бокам', 'Разгибай до прямых рук', 'Возвращай до ~90°, локти не двигаются'],
    mistakes: ['Локти уходят вперёд', 'Давление корпусом'] },
  { id: 'overhead_ext', name: 'Разгибание из-за головы на блоке', group: 'arms', role: 'triceps', equipment: 'cable', img: 'Cable_Rope_Overhead_Triceps_Extension', stress: ['shoulder'], compound: false,
    cues: ['Спиной к блоку, канат за головой', 'Локти смотрят вперёд и не расходятся', 'Разгибай вперёд-вверх'],
    mistakes: ['Локти разъезжаются'] },
  { id: 'skull', name: 'Французский жим с EZ-грифом', group: 'arms', role: 'triceps', equipment: 'barbell', img: 'EZ-Bar_Skullcrusher', stress: [], compound: false,
    cues: ['Лёжа, гриф над лбом', 'Сгибай только в локтях', 'Локти смотрят в потолок'],
    mistakes: ['Локти разводятся'] },

  // ——— Пресс ———
  { id: 'cable_crunch', name: 'Скручивания на блоке', group: 'core', role: 'core', equipment: 'cable', img: 'Cable_Crunch', stress: [], compound: false,
    cues: ['На коленях, канат у головы', 'Скручивайся, сближая рёбра и таз', 'Бёдра неподвижны'],
    mistakes: ['Тянуть руками', 'Сгибание в тазу вместо скручивания'] },
  { id: 'leg_raise', name: 'Подъём ног в висе', group: 'core', role: 'core', equipment: 'bodyweight', img: 'Hanging_Leg_Raise', stress: [], compound: false,
    cues: ['Вис на перекладине без раскачки', 'Поднимай ноги, подкручивая таз', 'Медленно опускай'],
    mistakes: ['Раскачка', 'Махи ногами'] },
]

export const EXERCISES: Exercise[] = D.map((d) => ({ lower: false, compound: false, ...d }))

const byId = new Map(EXERCISES.map((e) => [e.id, e]))

export function getExercise(id: string): Exercise {
  return byId.get(id) ?? { id, name: id, group: 'core', role: 'core', equipment: 'machine', img: '', stress: [], lower: false, compound: false, cues: [], mistakes: [] }
}

export const GROUP_LABEL: Record<Exercise['group'], string> = {
  legs: 'Ноги',
  glutes: 'Ягодицы',
  chest: 'Грудь',
  back: 'Спина',
  shoulders: 'Плечи',
  arms: 'Руки',
  core: 'Пресс',
}

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'штанга',
  dumbbell: 'гантели',
  machine: 'тренажёр',
  cable: 'блок',
  bodyweight: 'свой вес',
}

export function usable(e: Exercise, unavailable: string[], limits: Limit[]): boolean {
  return !unavailable.includes(e.id) && !e.stress.some((s) => limits.includes(s))
}

/** Замены: та же роль, потом та же группа мышц. Недоступные в зале — в конце. */
export function alternatives(id: string, unavailable: string[] = [], limits: Limit[] = []): Exercise[] {
  const e = getExercise(id)
  const sameRole = EXERCISES.filter((x) => x.id !== id && x.role === e.role)
  const sameGroup = EXERCISES.filter((x) => x.id !== id && x.role !== e.role && x.group === e.group)
  const all = [...sameRole, ...sameGroup]
  return [...all.filter((x) => usable(x, unavailable, limits)), ...all.filter((x) => !usable(x, unavailable, limits))]
}

export function tiktokUrl(e: Exercise): string {
  return `https://www.tiktok.com/search?q=${encodeURIComponent(`${e.name} техника`)}`
}

export function imageUrls(e: Exercise): string[] {
  return e.img ? [`./ex/${e.img}/0.jpg`, `./ex/${e.img}/1.jpg`] : []
}
