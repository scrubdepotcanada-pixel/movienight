import type { Translation } from "./locales";

export const farhadiPath = "/movies-like/a-separation";
export const farhadiTitles = {
  en: "4 movies like A Separation by Asghar Farhadi",
  fa: "۴ فیلم شبیه جدایی نادر از سیمین از اصغر فرهادی",
  es: "4 películas como Nader y Simin, una separación, de Asghar Farhadi",
  fr: "4 films comme Une séparation d’Asghar Farhadi",
};

type Copy = { intro: string; minutes: string; question: string; answer: string;
  films: Record<number, [string, string]> };

export const farhadiCopy: Record<Translation, Copy> = {
  fa: {
    intro: "اگر در «جدایی نادر از سیمین» مدام نظرتان دربارهٔ حق و ناحق عوض می‌شد، «درباره الی» را ببینید. اگر بیشتر نگران ترمه بودید، «گذشته» انتخاب بهتری است.",
    minutes: "دقیقه",
    question: "کدام فیلم فرهادی را می‌شود در کمتر از دو ساعت دید؟",
    answer: "از بین این چهار فیلم، فقط «درباره الی» با ۱۱۹ دقیقه زیر دو ساعت است. برای «فروشنده» ۱۲۵ دقیقه، «قهرمان» ۱۲۷ دقیقه و «گذشته» ۱۳۰ دقیقه وقت بگذارید.",
    films: {
      37181: ["درباره الی", "چند دوست در سفر شمال سعی می‌کنند برای یک اتفاق توضیحی پیدا کنند. مثل صحنهٔ راه‌پله در «جدایی»، آنچه ندیده‌ایم سرنوشت آدم‌ها را تعیین می‌کند. این بار حواستان به حرف‌هایی باشد که جمع به جای یک نفر می‌زند."],
      152780: ["گذشته", "احمد برای طلاق به فرانسه برمی‌گردد و کم‌کم پای دختر نوجوان خانواده به ماجرای بزرگ‌ترها باز می‌شود. اگر سکوت ترمه در دادگاه یادتان مانده، به لحظه‌هایی دقت کنید که لوسی تصمیم می‌گیرد چه چیزی را به مادرش بگوید. بیشتر گفت‌وگوها به زبان فرانسوی است."],
      672208: ["قهرمان", "رحیم در مرخصی از زندان می‌خواهد کیفی پر از سکه را به صاحبش برگرداند. این بار به جای قاضی، مردم شهر دربارهٔ او حکم می‌دهند. ببینید وقتی ماجرا به تلویزیون می‌رسد، کدام جزئیات از روایت حذف می‌شوند."],
      375315: ["فروشنده", "بعد از حادثه‌ای در خانهٔ تازه، رعنا و عماد دربارهٔ برخورد با ماجرا هم‌نظر نیستند. اگر اختلاف نادر و سیمین بر سر تصمیم‌های مشترک برایتان جالب بود، اینجا ببینید پیگیری عماد چه زمانی از خواستهٔ رعنا فاصله می‌گیرد. موضوع تعرض ممکن است برای بعضی بینندگان آزاردهنده باشد."],
    },
  },
  es: {
    intro: "Si cambiaste de opinión varias veces sobre quién decía la verdad, empieza por A propósito de Elly. Si lo que más te preocupó fue la hija de la pareja, elige El pasado.",
    minutes: "min",
    question: "¿Cuál de estas películas dura menos de dos horas?",
    answer: "Solo A propósito de Elly, de 119 minutos. Las otras tres duran entre 125 y 130 minutos.",
    films: {
      37181: ["A propósito de Elly", "Un grupo de amigos intenta explicar una desaparición junto al mar Caspio. Como en la escalera de Nader, el instante que nadie vio pesa más que todos los testimonios. Fíjate en quién habla por Elly."],
      152780: ["El pasado", "Ahmad vuelve a Francia para firmar el divorcio. Si te impactó el silencio de Termeh, observa cómo Lucie decide qué contarle a su madre sobre la nueva pareja de esta. La mayor parte del diálogo es en francés."],
      672208: ["Un héroe", "Durante un permiso penitenciario, Rahim intenta devolver un bolso con monedas de oro. Esta vez el público hace de juez. Compara la primera versión de la historia con la que llega a la televisión."],
      375315: ["El viajante", "Tras una agresión en su casa, Rana y Emad discrepan sobre cómo actuar. La tensión nace de una pregunta incómoda. ¿En qué momento deja Emad de escuchar a la persona que quiere proteger? Incluye el tema de la violencia sexual."],
    },
  },
  fr: {
    intro: "Si vous avez changé plusieurs fois d’avis sur la sincérité de Nader, commencez par À propos d’Elly. Si vous pensiez surtout à sa fille, choisissez Le Passé.",
    minutes: "min",
    question: "Lequel de ces films dure moins de deux heures ?",
    answer: "Seul À propos d’Elly dure moins de deux heures, avec 119 minutes. Les trois autres durent entre 125 et 130 minutes.",
    films: {
      37181: ["À propos d’Elly", "Des amis tentent de reconstituer une disparition au bord de la mer Caspienne. Comme dans l’escalier de Nader, un instant que personne n’a vu devient décisif. Écoutez qui prend la parole à la place d’Elly."],
      152780: ["Le Passé", "Ahmad revient en France pour divorcer. Si le silence de Termeh vous a marqué, observez les hésitations de Lucie quand elle doit parler à sa mère du nouveau compagnon de celle-ci. Les dialogues sont surtout en français."],
      672208: ["Un héros", "En permission de prison, Rahim cherche à rendre un sac de pièces d’or. Cette fois, toute la ville se fait juge. Quels détails disparaissent quand son récit passe à la télévision ?"],
      375315: ["Le Client", "Après une agression chez eux, Rana et Emad ne sont pas d’accord sur la suite à donner. Comme chez Nader et Simin, chaque décision engage le couple. À quel moment Emad cesse-t-il d’écouter Rana ? Le film aborde les violences sexuelles."],
    },
  },
};
