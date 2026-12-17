const COPY={
  "es": {
    "kicker": "LA PLATAFORMA",
    "title": "¿Qué es Kombax?",
    "intro": "Kombax reúne la gestión de clubes, la trayectoria deportiva y las oportunidades del sector de los deportes de contacto. Con una sola cuenta puedes pasar de tu espacio personal a los espacios de club, marca o federación que tengas autorizados.",
    "note": "Puedes explorar parte de Kombax sin cuenta. Las funciones de gestión, compra y comunicación dependen de tu perfil, tus permisos y los servicios activos.",
    "cards": [
      [
        "search",
        "Descubrir",
        "Busca peleadores por disciplina, peso, zona o disponibilidad. Consulta los carnets visibles en el Directorio Deportivo, según sus permisos de publicación."
      ],
      [
        "users",
        "Gestión de clubes",
        "Organiza grupos y horarios, crea clases puntuales o semanales, registra asistencia y gestiona alumnos, invitaciones y documentos."
      ],
      [
        "wallet",
        "Cuotas y cobros",
        "Gestiona cuotas y cargos, registra cobros, emite recibos y lleva el seguimiento de pagos y avisos."
      ],
      [
        "calendar",
        "Kombax Events",
        "Consulta eventos e inscripciones. Los organizadores con acceso pueden gestionar su cartelera y participantes."
      ],
      [
        "shoppingBag",
        "Kombax Showcase",
        "Explora productos y servicios sin cuenta. Inicia sesión para comprar; las marcas con acceso pueden gestionar su catálogo."
      ],
      [
        "network",
        "Kombax Social",
        "Crea tu perfil, comparte contenido, conecta con otros perfiles y conversa. Se accede con cuenta."
      ],
      [
        "medal",
        "Perfiles y federaciones",
        "Gestiona tu identidad deportiva o profesional. Los clubes y las federaciones autorizadas pueden gestionar sus licencias y vinculaciones."
      ],
      [
        "sparkles",
        "Familias y Kombax Assist",
        "Consulta clases, cuotas y comunicados vinculados a tu familia. Usa la guía gratis o prepara una importación si tu espacio tiene acceso."
      ]
    ]
  },
  "ca": {
    "kicker": "LA PLATAFORMA",
    "title": "Què és Kombax?",
    "intro": "Kombax reuneix la gestió de clubs, la trajectòria esportiva i les oportunitats dels esports de contacte. Amb un sol compte pots accedir als teus espais personals, de club, marca o federació autoritzats.",
    "note": "Pots explorar part de Kombax sense compte. Les funcions de gestió, compra i comunicació depenen del perfil, dels permisos i dels serveis actius.",
    "cards": [
      [
        "search",
        "Descobrir",
        "Cerca lluitadors per disciplina, pes, zona o disponibilitat. Consulta els carnets visibles al Directori Esportiu."
      ],
      [
        "users",
        "Gestió de clubs",
        "Organitza grups i horaris, crea classes puntuals o setmanals i gestiona assistència, alumnes, invitacions i documents."
      ],
      [
        "wallet",
        "Quotes i cobraments",
        "Gestiona càrrecs, registra cobraments, emet rebuts i consulta pagaments i avisos."
      ],
      [
        "calendar",
        "Kombax Events",
        "Consulta esdeveniments i inscripcions. Els organitzadors amb accés poden gestionar la cartellera i els participants."
      ],
      [
        "shoppingBag",
        "Kombax Showcase",
        "Explora productes i serveis sense compte. Inicia sessió per comprar."
      ],
      [
        "network",
        "Kombax Social",
        "Amb el teu compte, comparteix contingut i connecta i conversa amb altres perfils."
      ],
      [
        "medal",
        "Perfils i federacions",
        "Gestiona la teva identitat esportiva o professional. Les organitzacions autoritzades poden gestionar llicències i vinculacions."
      ],
      [
        "sparkles",
        "Famílies i Kombax Assist",
        "Consulta classes, quotes i comunicats familiars. Fes servir la guia gratuïta o prepara una importació si hi tens accés."
      ]
    ]
  },
  "en": {
    "kicker": "THE PLATFORM",
    "title": "What is Kombax?",
    "intro": "Kombax brings together club management, athletic records and opportunities in combat sports. Use one account to switch between your personal space and the clubs, brands or federations you’re authorised to manage.",
    "note": "You can explore parts of Kombax without an account. Management, purchases and communication depend on your profile, permissions and active services.",
    "cards": [
      [
        "search",
        "Discover",
        "Find fighters by discipline, weight, location or availability. View sports cards published in the directory with permission."
      ],
      [
        "users",
        "Club management",
        "Organise groups and schedules, create one-off or weekly classes, and manage attendance, members, invitations and documents."
      ],
      [
        "wallet",
        "Fees and payments",
        "Manage charges, record payments, issue receipts and keep track of reminders."
      ],
      [
        "calendar",
        "Kombax Events",
        "Browse events and registrations. Eligible organisers can manage fight cards and participants."
      ],
      [
        "shoppingBag",
        "Kombax Showcase",
        "Browse products and services without an account. Sign in to buy; eligible brands can manage their catalogue."
      ],
      [
        "network",
        "Kombax Social",
        "Use your account to share content, connect with other profiles and have conversations."
      ],
      [
        "medal",
        "Profiles and federations",
        "Manage your athletic or professional identity. Authorised organisations can manage licences and affiliations."
      ],
      [
        "sparkles",
        "Families and Kombax Assist",
        "See classes, fees and club updates linked to your family. Use the free guide or prepare an import where available."
      ]
    ]
  }
};
export const kombaxAboutCopy=locale=>COPY[String(locale||"es").split("-")[0]]||COPY.en;
