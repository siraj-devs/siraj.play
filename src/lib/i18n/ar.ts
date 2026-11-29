const ar = {
  appName: 'سراج',
  common: {
    loading: 'جارٍ التحميل…',
    retry: 'إعادة المحاولة',
    close: 'إغلاق',
    language: 'English',
    languageLabel: 'تغيير اللغة إلى الإنجليزية',
    logout: 'تسجيل الخروج',
    points: (n: number) => `${n.toLocaleString('en')} نقطة`,
    seconds: (n: number) => `${n} ث`,
    question: (current: number, total: number) =>
      `السؤال ${current} من ${total}`,
    playersCount: (n: number) =>
      n === 0
        ? 'لا يوجد لاعبون'
        : n === 1
          ? 'لاعب واحد'
          : n === 2
            ? 'لاعبان'
            : `${n} لاعبين`,
    trueLabel: 'صح',
    falseLabel: 'خطأ',
    connection: {
      offline: 'انقطع الاتصال، نحاول إعادة الاتصال…',
      online: 'تم الاتصال',
    },
  },
  home: {
    title: 'انضم إلى اللعبة',
    pinLabel: 'رمز اللعبة',
    pinHint: 'أدخل الرمز المكوّن من 6 أرقام الظاهر على الشاشة',
    join: 'انضمام',
    joining: 'جارٍ الانضمام…',
    signedInAs: (name: string) => `مسجّل الدخول باسم ${name}`,
  },
  login: {
    title: 'سجّل الدخول للعب',
    subtitle: 'نستخدم حسابك لعرض اسمك في لوحة النتائج',
    with42: 'الدخول عبر 42',
    withDiscord: 'الدخول عبر Discord',
    guestLink: 'لست عضواً؟ انضم كضيف',
    errors: {
      state: 'انتهت صلاحية محاولة الدخول، حاول مرة أخرى.',
      denied: 'تم إلغاء تسجيل الدخول.',
      provider: 'تعذّر تسجيل الدخول، حاول مرة أخرى.',
    },
  },
  guest: {
    title: 'انضم كضيف',
    subtitle: 'اختر اسمًا يظهر على الشاشة. يحتاج المضيف إلى الموافقة.',
    nicknameLabel: 'الاسم المستعار',
    nicknameHint: 'من حرفين إلى ٢٠ حرفًا',
    submit: 'إرسال الطلب',
    submitting: 'جارٍ الإرسال…',
    waitingTitle: 'بانتظار موافقة المضيف',
    waitingBody: 'سيظهر اسمك في اللعبة بعد الموافقة.',
    cancel: 'إلغاء الطلب',
    cancelling: 'جارٍ الإلغاء…',
    declinedTitle: 'لم تتم الموافقة',
    declinedBody: 'اعتذر المضيف عن قبول طلبك هذه المرة.',
    badge: 'ضيف',
  },
  errors: {
    bad_request: 'طلب غير صالح.',
    unauthenticated: 'يجب تسجيل الدخول أولًا.',
    forbidden: 'غير مسموح.',
    not_found: 'اللعبة غير موجودة.',
    invalid_pin: 'الرمز غير صحيح أو أن اللعبة غير متاحة.',
    rate_limited: 'محاولات كثيرة، انتظر قليلًا ثم حاول مجددًا.',
    kicked: 'تمت إزالتك من هذه اللعبة.',
    declined: 'لم تتم الموافقة على طلب انضمامك.',
    game_full: 'اللعبة ممتلئة.',
    pending_full: 'طلبات الانضمام كثيرة الآن، حاول لاحقًا.',
    nickname_invalid: 'الاسم المستعار غير صالح.',
    nickname_taken: 'هذا الاسم مستخدم بالفعل.',
    not_joinable: 'لا يمكن الانضمام الآن.',
    question_closed: 'انتهى وقت هذا السؤال.',
    already_answered: 'لقد أجبت عن هذا السؤال بالفعل.',
    invalid_answer: 'إجابة غير صالحة.',
    too_early: 'لم ينتهِ الوقت بعد.',
    no_players: 'لا يوجد لاعبون بعد.',
    invalid_signature: 'توقيع غير صالح.',
    idempotency_conflict: 'تعارض في الطلب.',
    server_error: 'حدث خطأ، حاول مرة أخرى.',
    network: 'تعذّر الاتصال بالخادم.',
  },
  player: {
    lobbyTitle: 'أنت في اللعبة!',
    lobbyWaiting: 'بانتظار أن يبدأ المضيف…',
    seeYourName: 'هل ترى اسمك على الشاشة؟',
    timeLeft: 'الوقت المتبقي',
    submit: 'إرسال',
    submitting: 'جارٍ الإرسال…',
    answerSent: 'تم إرسال إجابتك',
    waitingOthers: 'بانتظار بقية اللاعبين…',
    timeUp: 'انتهى الوقت',
    selectAll: 'اختر كل الإجابات الصحيحة',
    selected: (n: number) => `تم اختيار ${n}`,
    puzzleHint: 'رتّب العناصر بالترتيب الصحيح',
    moveUp: (item: string) => `تحريك «${item}» للأعلى`,
    moveDown: (item: string) => `تحريك «${item}» للأسفل`,
    sliderLabel: 'اختر قيمة',
    correct: 'إجابة صحيحة!',
    partial: 'إجابة صحيحة جزئيًا',
    wrong: 'إجابة خاطئة',
    noAnswer: 'لم تُجب',
    earned: (n: number) => `+${n.toLocaleString('en')}`,
    yourScore: 'مجموعك',
    yourRank: (rank: number) => `ترتيبك: ${rank}`,
    finalTitle: 'انتهت اللعبة',
    finalRank: (rank: number, total: number) =>
      `حللت في المركز ${rank} من ${total}`,
    kickedTitle: 'تمت إزالتك',
    backHome: 'العودة للرئيسية',
    watchScreen: 'انظر إلى الشاشة',
  },
  host: {
    joinAt: (host: string) => `انضم عبر ${host}`,
    pin: 'رمز اللعبة',
    scanToJoin: 'امسح الرمز للانضمام',
    waitingPlayers: 'بانتظار اللاعبين…',
    start: 'ابدأ اللعبة',
    kick: (name: string) => `إزالة ${name}`,
    guestBadge: 'ضيف',
    requestsTitle: 'طلبات الانضمام',
    requestsEmpty: 'لا توجد طلبات معلّقة',
    requestAge: (seconds: number) =>
      seconds < 60 ? `منذ ${seconds} ث` : `منذ ${Math.floor(seconds / 60)} د`,
    accept: 'قبول',
    decline: 'رفض',
    acceptAll: 'قبول الكل',
    answers: 'إجابات',
    closeNow: 'أنهِ السؤال الآن',
    next: 'التالي',
    showLeaderboard: 'لوحة الصدارة',
    nextQuestion: 'السؤال التالي',
    finish: 'إنهاء وعرض النتائج',
    end: 'إنهاء اللعبة',
    endConfirmTitle: 'إنهاء اللعبة؟',
    endConfirmBody: 'سيتم إيقاف اللعبة وإرسال النتائج الحالية.',
    cancel: 'إلغاء',
    confirm: 'تأكيد',
    correctAnswer: 'الإجابة الصحيحة',
    correctOrder: 'الترتيب الصحيح',
    correctValue: (value: string) => `القيمة الصحيحة: ${value}`,
    tolerance: (value: string) => `(± ${value})`,
    distribution: (correct: number, partial: number, wrong: number) =>
      `صحيحة ${correct} · جزئية ${partial} · خاطئة ${wrong}`,
    leaderboard: 'لوحة الصدارة',
    podium: 'النتائج النهائية',
    noAccessTitle: 'رابط المضيف غير صالح',
    noAccessBody:
      'انتهت صلاحية الرابط. افتح اللعبة من جديد من لوحة التحكم للحصول على رابط جديد.',
    finishedTitle: 'انتهت اللعبة',
    resultsSent: 'تم حفظ النتائج.',
  },
  notFound: 'الصفحة غير موجودة',
};

export default ar;

type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : { [K in keyof T]: Widen<T[K]> };

export type Dictionary = Widen<typeof ar>;
