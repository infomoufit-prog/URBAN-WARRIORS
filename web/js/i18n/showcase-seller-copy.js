import {getLocale} from './index.js';
const locales=['es','en','fr','pt','it','de','th','fil'];
const copy=Object.freeze({
  "start": [
    "Empieza por tu catálogo",
    "Start with your catalog",
    "Commencez par votre catalogue",
    "Comece pelo seu catálogo",
    "Inizia dal tuo catalogo",
    "Beginne mit deinem Katalog",
    "เริ่มจากแค็ตตาล็อกของคุณ",
    "Magsimula sa iyong katalogo"
  ],
  "draftHint": [
    "Crea un borrador, revisa la ficha y publícala cuando esté lista. Guardar no publica nada.",
    "Create a draft, check the listing and publish when ready. Saving does not publish it.",
    "Créez un brouillon, vérifiez la fiche et publiez-la quand elle est prête. L’enregistrement ne publie rien.",
    "Crie um rascunho, reveja a ficha e publique quando estiver pronta. Guardar não publica nada.",
    "Crea una bozza, rivedi la scheda e pubblicala quando è pronta. Il salvataggio non pubblica nulla.",
    "Erstelle einen Entwurf, prüfe den Eintrag und veröffentliche ihn, wenn er fertig ist. Speichern veröffentlicht nichts.",
    "สร้างฉบับร่าง ตรวจสอบรายการ และเผยแพร่เมื่อพร้อม การบันทึกจะไม่เผยแพร่รายการ",
    "Gumawa ng draft, suriin ang listing at i-publish kapag handa na. Hindi ito nalalathala sa pag-save."
  ],
  "basics": [
    "Lo básico de tu ficha",
    "Listing basics",
    "Les éléments essentiels",
    "Dados básicos da ficha",
    "Dati essenziali della scheda",
    "Grunddaten des Eintrags",
    "ข้อมูลพื้นฐานของรายการ",
    "Mga pangunahing detalye"
  ],
  "advanced": [
    "Opciones avanzadas",
    "Advanced options",
    "Options avancées",
    "Opções avançadas",
    "Opzioni avanzate",
    "Erweiterte Optionen",
    "ตัวเลือกขั้นสูง",
    "Mga advanced na opsyon"
  ],
  "advancedHint": [
    "Galería, enlaces, stock, entrega y seguridad",
    "Gallery, links, stock, delivery and safety",
    "Galerie, liens, stock, livraison et sécurité",
    "Galeria, ligações, stock, entrega e segurança",
    "Galleria, link, scorte, consegna e sicurezza",
    "Galerie, Links, Bestand, Lieferung und Sicherheit",
    "แกลเลอรี ลิงก์ สต็อก การจัดส่ง และความปลอดภัย",
    "Gallery, mga link, stock, paghahatid at kaligtasan"
  ],
  "create": [
    "Crear borrador",
    "Create draft",
    "Créer un brouillon",
    "Criar rascunho",
    "Crea bozza",
    "Entwurf erstellen",
    "สร้างฉบับร่าง",
    "Gumawa ng draft"
  ],
  "saveDraft": [
    "Guardar borrador",
    "Save draft",
    "Enregistrer le brouillon",
    "Guardar rascunho",
    "Salva bozza",
    "Entwurf speichern",
    "บันทึกฉบับร่าง",
    "I-save ang draft"
  ],
  "verify": [
    "Verificación del vendedor",
    "Seller verification",
    "Vérification du vendeur",
    "Verificação do vendedor",
    "Verifica del venditore",
    "Verkäuferprüfung",
    "การยืนยันผู้ขาย",
    "Beripikasyon ng seller"
  ],
  "identity": [
    "Identidad de la entidad",
    "Business identity",
    "Identité de l’entité",
    "Identidade da entidade",
    "Identità dell’organizzazione",
    "Identität der Organisation",
    "ข้อมูลยืนยันตัวตนขององค์กร",
    "Pagkakakilanlan ng organisasyon"
  ],
  "application": [
    "Solicitud de vendedor",
    "Seller application",
    "Demande de vendeur",
    "Pedido de vendedor",
    "Domanda di abilitazione del venditore",
    "Verkäuferantrag",
    "คำขอเป็นผู้ขาย",
    "Aplikasyon ng seller"
  ],
  "policies": [
    "Condiciones de venta",
    "Seller terms",
    "Conditions de vente",
    "Condições de venda",
    "Condizioni di vendita",
    "Verkaufsbedingungen",
    "เงื่อนไขการขาย",
    "Mga tuntunin sa pagbebenta"
  ],
  "stripe": [
    "Stripe Connect",
    "Stripe Connect",
    "Stripe Connect",
    "Stripe Connect",
    "Stripe Connect",
    "Stripe Connect",
    "Stripe Connect",
    "Stripe Connect"
  ],
  "ready": [
    "Completado",
    "Complete",
    "Terminé",
    "Concluído",
    "Completato",
    "Abgeschlossen",
    "เสร็จแล้ว",
    "Tapos na"
  ],
  "pending": [
    "Por completar",
    "To complete",
    "À compléter",
    "Por concluir",
    "Da completare",
    "Noch offen",
    "ยังไม่เสร็จ",
    "Kailangang tapusin"
  ],
  "draft": [
    "Borrador",
    "Draft",
    "Brouillon",
    "Rascunho",
    "Bozza",
    "Entwurf",
    "ฉบับร่าง",
    "Draft"
  ],
  "review": [
    "En revisión",
    "Under review",
    "En cours d’examen",
    "Em análise",
    "In verifica",
    "Wird geprüft",
    "กำลังตรวจสอบ",
    "Sinusuri"
  ],
  "info": [
    "Falta información",
    "More information needed",
    "Informations manquantes",
    "Falta informação",
    "Informazioni mancanti",
    "Weitere Angaben benötigt",
    "ต้องการข้อมูลเพิ่มเติม",
    "Kailangan ng karagdagang impormasyon"
  ],
  "limited": [
    "Cuenta limitada",
    "Account limited",
    "Compte limité",
    "Conta limitada",
    "Account limitato",
    "Konto eingeschränkt",
    "บัญชีถูกจำกัด",
    "Limitado ang account"
  ],
  "suspended": [
    "Cuenta suspendida",
    "Account suspended",
    "Compte suspendu",
    "Conta suspensa",
    "Account sospeso",
    "Konto gesperrt",
    "บัญชีถูกระงับ",
    "Suspendido ang account"
  ],
  "rejected": [
    "Solicitud rechazada",
    "Application rejected",
    "Demande rejetée",
    "Pedido rejeitado",
    "Domanda respinta",
    "Antrag abgelehnt",
    "คำขอถูกปฏิเสธ",
    "Tinanggihan ang aplikasyon"
  ],
  "step": [
    "Siguiente paso",
    "Next step",
    "Étape suivante",
    "Próximo passo",
    "Passaggio successivo",
    "Nächster Schritt",
    "ขั้นตอนถัดไป",
    "Susunod na hakbang"
  ],
  "plan": [
    "Verificación y plan son independientes. Publicar una ficha no activa los cobros.",
    "Verification and your plan are separate. Publishing a listing does not enable payments.",
    "La vérification et l’offre sont distinctes. Publier une fiche n’active pas les paiements.",
    "A verificação e o plano são independentes. Publicar uma ficha não ativa os pagamentos.",
    "La verifica e il piano sono separati. Pubblicare una scheda non abilita i pagamenti.",
    "Prüfung und Tarif sind getrennt. Das Veröffentlichen eines Eintrags aktiviert keine Zahlungen.",
    "การยืนยันและแพ็กเกจแยกจากกัน การเผยแพร่รายการจะไม่เปิดรับชำระเงิน",
    "Magkahiwalay ang beripikasyon at plan. Hindi pinapagana ng pag-publish ang pagtanggap ng bayad."
  ],
  "unavailable": [
    "No se pudo consultar la verificación. Inténtalo de nuevo.",
    "Verification status could not be loaded. Try again.",
    "Impossible de consulter l’état de la vérification. Réessayez.",
    "Não foi possível consultar a verificação. Tente de novo.",
    "Impossibile consultare lo stato della verifica. Riprova.",
    "Der Prüfstatus konnte nicht geladen werden. Versuche es erneut.",
    "โหลดสถานะการยืนยันไม่ได้ โปรดลองอีกครั้ง",
    "Hindi ma-load ang estado ng beripikasyon. Subukan muli."
  ],
  "search": [
    "Busca por nombre o SKU",
    "Search by name or SKU",
    "Rechercher par nom ou SKU",
    "Procurar por nome ou SKU",
    "Cerca per nome o SKU",
    "Nach Name oder SKU suchen",
    "ค้นหาตามชื่อหรือ SKU",
    "Maghanap gamit ang pangalan o SKU"
  ],
  "filter": [
    "Estado de la ficha",
    "Listing status",
    "État de la fiche",
    "Estado da ficha",
    "Stato della scheda",
    "Eintragsstatus",
    "สถานะรายการ",
    "Estado ng listing"
  ],
  "all": [
    "Todos los estados",
    "All statuses",
    "Tous les états",
    "Todos os estados",
    "Tutti gli stati",
    "Alle Status",
    "ทุกสถานะ",
    "Lahat ng estado"
  ],
  "published": [
    "Publicado",
    "Published",
    "Publié",
    "Publicado",
    "Pubblicato",
    "Veröffentlicht",
    "เผยแพร่แล้ว",
    "Na-publish"
  ],
  "archived": [
    "Archivado o retirado",
    "Archived or withdrawn",
    "Archivé ou retiré",
    "Arquivado ou retirado",
    "Archiviato o ritirato",
    "Archiviert oder zurückgezogen",
    "เก็บถาวรหรือถอนแล้ว",
    "Na-archive o inalis"
  ],
  "blocked": [
    "Fuera de capacidad",
    "Over capacity",
    "Hors capacité",
    "Fora da capacidade",
    "Oltre capacità",
    "Kapazitätsgrenze erreicht",
    "เกินจำนวนที่รองรับ",
    "Lampas sa kapasidad"
  ],
  "none": [
    "No hay resultados entre las fichas cargadas.",
    "No matches in the loaded listings.",
    "Aucun résultat parmi les fiches chargées.",
    "Nenhum resultado entre as fichas carregadas.",
    "Nessun risultato tra le schede caricate.",
    "Keine Treffer in den geladenen Einträgen.",
    "ไม่พบผลลัพธ์ในรายการที่โหลดแล้ว",
    "Walang tugma sa mga na-load na listing."
  ],
  "tools": [
    "Más herramientas",
    "More tools",
    "Plus d’outils",
    "Mais ferramentas",
    "Altri strumenti",
    "Weitere Werkzeuge",
    "เครื่องมือเพิ่มเติม",
    "Iba pang tool"
  ],
  "services": [
    "Galería, enlaces y opciones de contacto",
    "Gallery, links and contact options",
    "Galerie, liens et options de contact",
    "Galeria, ligações e opções de contacto",
    "Galleria, link e opzioni di contatto",
    "Galerie, Links und Kontaktoptionen",
    "แกลเลอรี ลิงก์ และตัวเลือกการติดต่อ",
    "Gallery, mga link at mga opsyon sa pakikipag-ugnayan"
  ]
});
export function sellerCopy(key){const i=locales.indexOf(getLocale());return copy[key]?.[i<0?0:i]??'';}
