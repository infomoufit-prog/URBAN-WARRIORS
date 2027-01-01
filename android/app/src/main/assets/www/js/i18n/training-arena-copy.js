// Localized copy for original audio selectors, local playback and read-only Arena.
const musicCopy={
 es:['Música de entrenamiento','Seleccionar canciones del dispositivo','Anterior','Reproducir','Pausar','Siguiente','Volumen de música','Aleatorio','Repetir lista','Prioridad a los avisos','Sin canciones seleccionadas','No se pudo reproducir este archivo.','Abrir otra plataforma','Inicia tu música en la otra aplicación y vuelve al temporizador. La reproducción simultánea depende del dispositivo. Usa música con los derechos correspondientes.','Los archivos permanecen en tu dispositivo durante esta sesión.'],
 en:['Workout music','Choose songs from your device','Previous','Play','Pause','Next','Music volume','Shuffle','Repeat playlist','Prioritize timer cues','No songs selected','Unable to play this file.','Open another platform','Start music in the other app and return to the timer. Simultaneous playback depends on your device. Use music you have rights to play.','Files stay on your device for this session.'],
 ca:['Música d’entrenament','Selecciona cançons del dispositiu','Anterior','Reprodueix','Pausa','Següent','Volum de música','Aleatori','Repeteix la llista','Prioritat dels avisos','Cap cançó seleccionada','No s’ha pogut reproduir el fitxer.','Obre una altra plataforma','Inicia la música a l’altra aplicació i torna al temporitzador. La reproducció simultània depèn del dispositiu. Utilitza música amb els drets corresponents.','Els fitxers es mantenen al dispositiu durant aquesta sessió.']
,
 fr:["Musique d’entraînement", "Choisir des morceaux sur votre appareil", "Précédent", "Lire", "Pause", "Suivant", "Volume de la musique", "Lecture aléatoire", "Répéter la playlist", "Priorité aux signaux du chronomètre", "Aucun morceau sélectionné", "Impossible de lire ce fichier.", "Ouvrir une autre plateforme", "Lancez votre musique dans l’autre application puis revenez au chronomètre. La lecture simultanée dépend de votre appareil. Utilisez de la musique dont vous possédez les droits.", "Les fichiers restent sur votre appareil pendant cette session."],
 pt:["Música de treino", "Selecionar músicas do dispositivo", "Anterior", "Reproduzir", "Pausar", "Seguinte", "Volume da música", "Aleatório", "Repetir lista", "Prioridade aos avisos", "Nenhuma música selecionada", "Não foi possível reproduzir este ficheiro.", "Abrir outra plataforma", "Inicie a música na outra aplicação e volte ao cronómetro. A reprodução simultânea depende do dispositivo. Use músicas para as quais tem direitos.", "Os ficheiros permanecem no dispositivo durante esta sessão."],
 it:["Musica per allenamento", "Seleziona brani dal dispositivo", "Precedente", "Riproduci", "Pausa", "Successivo", "Volume musica", "Casuale", "Ripeti playlist", "Priorità agli avvisi", "Nessun brano selezionato", "Impossibile riprodurre questo file.", "Apri un’altra piattaforma", "Avvia la musica nell’altra app e torna al timer. La riproduzione simultanea dipende dal dispositivo. Usa musica per cui hai i diritti.", "I file restano sul dispositivo durante questa sessione."],
 de:["Trainingsmusik", "Titel vom Gerät auswählen", "Zurück", "Wiedergabe", "Pause", "Weiter", "Musiklautstärke", "Zufallswiedergabe", "Wiedergabeliste wiederholen", "Timersignale priorisieren", "Keine Titel ausgewählt", "Diese Datei kann nicht abgespielt werden.", "Andere Plattform öffnen", "Starte die Musik in der anderen App und kehre zum Timer zurück. Die gleichzeitige Wiedergabe hängt vom Gerät ab. Nutze Musik, für die du die Rechte hast.", "Die Dateien bleiben während dieser Sitzung auf deinem Gerät."],
 th:["เพลงสำหรับฝึกซ้อม", "เลือกเพลงจากอุปกรณ์", "ก่อนหน้า", "เล่น", "หยุดชั่วคราว", "ถัดไป", "ระดับเสียงเพลง", "สุ่ม", "เล่นรายการซ้ำ", "ให้สัญญาณเวลาเป็นหลัก", "ยังไม่ได้เลือกเพลง", "ไม่สามารถเล่นไฟล์นี้ได้", "เปิดแพลตฟอร์มอื่น", "เปิดเพลงในแอปอื่นแล้วกลับมาที่ตัวจับเวลา การเล่นพร้อมกันขึ้นอยู่กับอุปกรณ์ ใช้เพลงที่คุณมีสิทธิ์เล่น", "ไฟล์จะอยู่บนอุปกรณ์ของคุณในเซสชันนี้"],
 fil:["Musika sa pagsasanay", "Pumili ng mga kanta sa device", "Nakaraan", "I-play", "I-pause", "Susunod", "Lakas ng musika", "Shuffle", "Ulitin ang playlist", "Unahin ang mga hudyat ng timer", "Walang napiling kanta", "Hindi ma-play ang file na ito.", "Magbukas ng ibang platform", "I-play ang musika sa ibang app at bumalik sa timer. Nakasalalay sa device ang sabay na playback. Gumamit ng musikang may karapatan kang patugtugin.", "Mananatili ang mga file sa device mo sa session na ito."]
};
export const trainingMusicLabels=locale=>musicCopy[String(locale).split('-')[0]]||musicCopy.en;

export const trainingSoundLabels={
 es:['Campana de ring','Bocina','Gong','Silbato','Cuenta atrás','Final de entrenamiento'],
 ca:['Campana de ring','Botzina','Gong','Xiulet','Compte enrere','Final de l’entrenament'],
 en:['Ring bell','Horn','Gong','Whistle','Countdown','Workout finish'],
 fr:['Cloche de ring','Klaxon','Gong','Sifflet','Compte à rebours','Fin de séance'],
 pt:['Campainha de ringue','Buzina','Gongo','Apito','Contagem decrescente','Fim do treino'],
 it:['Campana da ring','Sirena','Gong','Fischietto','Conto alla rovescia','Fine allenamento'],
 de:['Ringglocke','Hupe','Gong','Pfeife','Countdown','Trainingsende'],
 th:['ระฆังเวที','แตร','ฆ้อง','นกหวีด','นับถอยหลัง','จบการฝึก'],
 fil:['Kampana ng ring','Busina','Gong','Pito','Countdown','Tapos na ang pagsasanay']
};
const arenaLocales=['en','fr','pt','it','de','th','fil'];
const arenaCopy={
 'Participante':['Participant','Participant','Participante','Partecipante','Teilnehmer','ผู้เข้าร่วม','Kalahok'],
 'Competidor':['Competitor','Compétiteur','Competidor','Concorrente','Wettkämpfer','นักกีฬา','Kakumpitensya'],
 'Resultado registrado':['Result recorded','Résultat enregistré','Resultado registado','Risultato registrato','Ergebnis erfasst','บันทึกผลแล้ว','Naitalang resulta'],
 'Cartelera y resultados':['Fight card and results','Programme et résultats','Cartaz e resultados','Programma e risultati','Kampfprogramm und Ergebnisse','รายการแข่งขันและผลการแข่งขัน','Mga laban at resulta'],
 'Evento privado · acceso autorizado':['Private event · authorized access','Événement privé · accès autorisé','Evento privado · acesso autorizado','Evento privato · accesso autorizzato','Private Veranstaltung · autorisierter Zugang','กิจกรรมส่วนตัว · ผู้ได้รับอนุญาตเท่านั้น','Pribadong kaganapan · awtorisadong access'],
 'Cartelera y resultados oficiales':['Fight card and official results','Programme et résultats officiels','Cartaz e resultados oficiais','Programma e risultati ufficiali','Kampfprogramm und offizielle Ergebnisse','รายการแข่งขันและผลอย่างเป็นทางการ','Mga laban at opisyal na resulta'],
 'Actualización automática cada 10 s':['Automatic refresh every 10 s','Actualisation automatique toutes les 10 s','Atualização automática a cada 10 s','Aggiornamento automatico ogni 10 s','Automatische Aktualisierung alle 10 s','อัปเดตอัตโนมัติทุก 10 วินาที','Awtomatikong update bawat 10 segundo'],
 'Buscar peleador o club':['Search fighter or club','Rechercher un combattant ou un club','Pesquisar lutador ou clube','Cerca atleta o club','Kämpfer oder Verein suchen','ค้นหานักสู้หรือสโมสร','Maghanap ng manlalaban o club'],
 'Estado del combate':['Bout status','État du combat','Estado do combate','Stato del combattimento','Kampfstatus','สถานะการแข่งขัน','Katayuan ng laban'],
 'Todos':['All','Tous','Todos','Tutti','Alle','ทั้งหมด','Lahat'],
 'En curso':['In progress','En cours','Em curso','In corso','Läuft','กำลังแข่งขัน','Kasalukuyang nagaganap'],
 'Resultados':['Results','Résultats','Resultados','Risultati','Ergebnisse','ผลการแข่งขัน','Mga resulta'],
 'Próximos':['Upcoming','À venir','Próximos','Prossimi','Bevorstehend','รายการถัดไป','Mga susunod'],
 'Ring o tatami':['Ring or mat','Ring ou tatami','Ringue ou tatami','Ring o tatami','Ring oder Tatami','เวทีหรือทาทามิ','Ring o tatami'],
 'Actualizar':['Refresh','Actualiser','Atualizar','Aggiorna','Aktualisieren','อัปเดต','I-update'],
 'Victorias por club':['Wins by club','Victoires par club','Vitórias por clube','Vittorie per club','Siege nach Verein','ชัยชนะตามสโมสร','Mga panalo bawat club'],
 'Pantalla completa':['Full screen','Plein écran','Ecrã inteiro','Schermo intero','Vollbild','เต็มหน้าจอ','Buong screen'],
 'KOMBAX Arena · Resultados':['KOMBAX Arena · Results','KOMBAX Arena · Résultats','KOMBAX Arena · Resultados','KOMBAX Arena · Risultati','KOMBAX Arena · Ergebnisse','KOMBAX Arena · ผลการแข่งขัน','KOMBAX Arena · Mga resulta'],
 'Ver eventos con Arena':['View events with Arena','Voir les événements avec Arena','Ver eventos com Arena','Vedi eventi con Arena','Veranstaltungen mit Arena ansehen','ดูกิจกรรมที่มี Arena','Tingnan ang mga event na may Arena'],
 'Arena · Resultados':['Arena · Results','Arena · Résultats','Arena · Resultados','Arena · Risultati','Arena · Ergebnisse','Arena · ผลการแข่งขัน','Arena · Mga resulta'],
 'Salir de pantalla completa':['Exit full screen','Quitter le plein écran','Sair do ecrã inteiro','Esci da schermo intero','Vollbild verlassen','ออกจากเต็มหน้าจอ','Lumabas sa buong screen'],
 'Pantalla pública sin datos personales':['Audience screen without personal data','Écran public sans données personnelles','Ecrã público sem dados pessoais','Schermo pubblico senza dati personali','Publikumsanzeige ohne persönliche Daten','หน้าจอผู้ชมไม่มีข้อมูลส่วนบุคคล','Screen para sa manonood na walang personal na data'],
 'Vista pública sin datos personales':['Audience view without personal data','Vue publique sans données personnelles','Vista pública sem dados pessoais','Vista pubblica senza dati personali','Publikumsansicht ohne persönliche Daten','มุมมองผู้ชมไม่มีข้อมูลส่วนบุคคล','Tanaw ng manonood na walang personal na data'],
 'Pantalla completa no disponible':['Full screen unavailable','Plein écran indisponible','Ecrã inteiro indisponível','Schermo intero non disponibile','Vollbild nicht verfügbar','ไม่สามารถใช้เต็มหน้าจอได้','Hindi available ang buong screen'],
 'Patrocinadores':['Sponsors','Sponsors','Patrocinadores','Sponsor','Sponsoren','ผู้สนับสนุน','Mga sponsor'],
 'Información no disponible':['Information unavailable','Informations indisponibles','Informação indisponível','Informazioni non disponibili','Information nicht verfügbar','ไม่มีข้อมูล','Hindi available ang impormasyon'],
 'Combates':['Bouts','Combats','Combates','Combattimenti','Kämpfe','การแข่งขัน','Mga laban'],
 'Todos los rings':['All rings','Tous les rings','Todos os ringues','Tutti i ring','Alle Ringe','ทุกเวที','Lahat ng ring'],
 '● EN CURSO':['● IN PROGRESS','● EN COURS','● EM CURSO','● IN CORSO','● LÄUFT','● กำลังแข่งขัน','● KASALUKUYAN'],
 'FINALIZADO':['FINISHED','TERMINÉ','TERMINADO','CONCLUSO','BEENDET','จบแล้ว','TAPOS NA'],
 'PRÓXIMO':['UPCOMING','À VENIR','A SEGUIR','PROSSIMO','BEVORSTEHEND','ถัดไป','SUSUNOD'],
 'ESQUINA ROJA':['RED CORNER','COIN ROUGE','CANTO VERMELHO','ANGOLO ROSSO','ROTE ECKE','มุมแดง','PULANG SULOK'],
 'ESQUINA AZUL':['BLUE CORNER','COIN BLEU','CANTO AZUL','ANGOLO BLU','BLAUE ECKE','มุมน้ำเงิน','ASUL NA SULOK'],
 'GANADOR':['WINNER','VAINQUEUR','VENCEDOR','VINCITORE','SIEGER','ผู้ชนะ','NANALO'],
 'Ver combate':['View bout','Voir le combat','Consultar combate','Vedi incontro','Kampf ansehen','ดูการแข่งขัน','Tingnan ang laban'],
 'No hay combates para estos filtros.':['No bouts match these filters.','Aucun combat ne correspond à ces filtres.','Nenhum combate corresponde a estes filtros.','Nessun combattimento corrisponde a questi filtri.','Keine Kämpfe entsprechen diesen Filtern.','ไม่มีการแข่งขันตรงกับตัวกรอง','Walang laban na tumutugma sa mga filter.'],
 'Balance de combates confirmados; no equivale a medallas ni clasificación federativa.':['Confirmed bout record; not a medal tally or federation ranking.','Bilan des combats confirmés ; ce ne sont ni des médailles ni un classement fédéral.','Balanço de combates confirmados; não equivale a medalhas nem classificação federativa.','Bilancio degli incontri confermati; non equivale a medaglie o classifica federale.','Bilanz bestätigter Kämpfe; keine Medaillenwertung oder Verbandsrangliste.','สถิติการแข่งขันที่ยืนยันแล้ว ไม่ใช่จำนวนเหรียญหรืออันดับสหพันธ์','Talaan ng mga kumpirmadong laban; hindi bilang ng medalya o ranggo ng pederasyon.'],
 'Club':['Club','Club','Clube','Club','Verein','สโมสร','Club'],
 'Victorias':['Wins','Victoires','Vitórias','Vittorie','Siege','ชนะ','Mga panalo'],
 'Derrotas':['Losses','Défaites','Derrotas','Sconfitte','Niederlagen','แพ้','Mga talo'],
 'Actualizado ·':['Updated ·','Actualisé ·','Atualizado ·','Aggiornato ·','Aktualisiert ·','อัปเดต ·','Na-update ·'],
 'No se pudo verificar el acceso o actualizar los resultados.':['Unable to verify access or refresh results.','Impossible de vérifier l’accès ou d’actualiser les résultats.','Não foi possível verificar o acesso ou atualizar os resultados.','Impossibile verificare l’accesso o aggiornare i risultati.','Zugang konnte nicht geprüft oder Ergebnisse nicht aktualisiert werden.','ไม่สามารถยืนยันสิทธิ์หรืออัปเดตผลการแข่งขันได้','Hindi ma-verify ang access o ma-update ang mga resulta.']
};
const newArenaCopy=new Set(['Ver eventos con Arena','KOMBAX Arena · Resultados','Arena · Resultados','Salir de pantalla completa','Pantalla pública sin datos personales','Vista pública sin datos personales','Evento privado · acceso autorizado','Actualización automática cada 10 s','Buscar peleador o club','Pantalla completa no disponible','Información no disponible','PRÓXIMO','Ver combate','Balance de combates confirmados; no equivale a medallas ni clasificación federativa.','No se pudo verificar el acceso o actualizar los resultados.']);
export function arenaLabel(source,locale){const index=arenaLocales.indexOf(String(locale||'').split('-')[0]);if(index<0)return source;return arenaCopy[source]?.[index]||source;}
export function localizeTrainingArenaText(source,locale){if(newArenaCopy.has(source))return arenaLabel(source,locale);if(source.startsWith('Actualizado · '))return arenaLabel('Actualizado ·',locale)+source.slice('Actualizado ·'.length);return '';}
