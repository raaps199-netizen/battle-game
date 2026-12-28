"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { makeRemeQuestion, remeAnswer } from "@/lib/reme";
import {
  addRemePoints,
  buyExtraTimeToken,
  playerWalletKey,
  readRemeWallet,
  REME_CORRECT_REWARD,
  REME_EXTRA_TIME_MS,
  REME_EXTRA_TIME_PRICE,
  saveRemeWallet,
  useExtraTimeToken,
  type RemeWallet,
} from "@/lib/reme-wallet";

type Mode = "bot" | "local";
type PlayerKey = "p1" | "p2";
type Phase = "setup" | "playing" | "round-result" | "finished";
type AnswerMap = { p1: number | null; p2: number | null };
type RoundResult = {
  round: number;
  question: number;
  expected: number;
  p1Answer: number | null;
  p2Answer: number | null;
  p1Correct: boolean;
  p2Correct: boolean;
  winner: PlayerKey | "tie";
};

const MAX_ROUNDS = 3;
const WINS_TO_FINISH = 2;

export default function RemePage() {
  const [modeChoice, setModeChoice] = useState<Mode>("bot");
  const [mode, setMode] = useState<Mode>("bot");
  const [playerOneName, setPlayerOneName] = useState("Pemain 1");
  const [playerTwoName, setPlayerTwoName] = useState("Pemain 2");
  const [phase, setPhase] = useState<Phase>("setup");
  const [round, setRound] = useState(1);
  const [question, setQuestion] = useState(0);
  const [turn, setTurn] = useState<PlayerKey>("p1");
  const [answers, setAnswers] = useState<AnswerMap>({ p1: null, p2: null });
  const [scores, setScores] = useState({ p1: 0, p2: 0 });
  const [wallet, setWallet] = useState<RemeWallet>({ balances: {}, extraTimeTokens: {} });
  const [walletReady, setWalletReady] = useState(false);
  const [shopNotice, setShopNotice] = useState("");
  const [timeBoostUsed, setTimeBoostUsed] = useState(false);
  const [timerRevision, setTimerRevision] = useState(0);
  const [history, setHistory] = useState<RoundResult[]>([]);
  const [notice, setNotice] = useState("");
  const roundResolvedRef = useRef(false);
  const playerOneSubmittedRef = useRef(false);
  const deadlineRef = useRef(0);

  useEffect(() => {
    setWallet(readRemeWallet());
    setWalletReady(true);
  }, []);

  useEffect(() => {
    if (walletReady) saveRemeWallet(wallet);
  }, [wallet, walletReady]);

  const finishBotRound = useCallback((answer: number | null, timedOut = false) => {
    if (phase !== "playing" || mode !== "bot" || roundResolvedRef.current) return;
    roundResolvedRef.current = true;

    const expected = remeAnswer(question);
    const playerCorrect = answer === expected;
    if (playerCorrect) {
      setWallet((current) => addRemePoints(current, playerOneName, REME_CORRECT_REWARD));
    }
    const winner: PlayerKey = playerCorrect ? "p1" : "p2";
    const nextScores = {
      ...scores,
      [winner]: scores[winner] + 1,
    };
    const result: RoundResult = {
      round,
      question,
      expected,
      p1Answer: answer,
      p2Answer: expected,
      p1Correct: playerCorrect,
      p2Correct: true,
      winner,
    };

    setAnswers({ p1: answer, p2: expected });
    setScores(nextScores);
    setHistory((current) => [...current, result]);
    setNotice(
      timedOut
        ? "Waktu habis. Bot menyelesaikan hitungannya lebih cepat."
        : playerCorrect
          ? "Tepat! Kamu mengamankan ronde ini."
          : "Belum tepat. Bot mendapat poin ronde ini.",
    );
    setPhase(
      round >= MAX_ROUNDS || nextScores.p1 >= WINS_TO_FINISH || nextScores.p2 >= WINS_TO_FINISH
        ? "finished"
        : "round-result",
    );
  }, [phase, mode, question, round, scores]);

  useEffect(() => {
    if (phase !== "playing" || mode !== "bot") return;
    const remaining = Math.max(0, deadlineRef.current - Date.now());
    const timer = window.setTimeout(() => finishBotRound(null, true), remaining);
    return () => window.clearTimeout(timer);
  }, [phase, mode, round, question, finishBotRound, timerRevision]);

  function buyTimeBoost() {
    if (!walletReady) return;
    if ((wallet.balances[playerWalletKey(playerOneName)] ?? 0) < REME_EXTRA_TIME_PRICE) {
      setShopNotice("Poin belum cukup untuk membeli Time Boost.");
      return;
    }

    setWallet((current) => buyExtraTimeToken(current, playerOneName) ?? current);
    setShopNotice("Time Boost berhasil dibeli. Token tersimpan di wallet kamu.");
  }

  function useTimeBoost() {
    if (phase !== "playing" || mode !== "bot" || timeBoostUsed) return;
    const updatedWallet = useExtraTimeToken(wallet, playerOneName);
    if (!updatedWallet) return;

    setWallet(updatedWallet);
    deadlineRef.current = Math.max(deadlineRef.current, Date.now()) + REME_EXTRA_TIME_MS;
    setTimeBoostUsed(true);
    setTimerRevision((current) => current + 1);
    setNotice("Time Boost aktif: tambahan 5 detik.");
  }

  function startGame() {
    roundResolvedRef.current = false;
    playerOneSubmittedRef.current = false;
    deadlineRef.current = Date.now() + 8_000;
    setTimeBoostUsed(false);
    setMode(modeChoice);
    setScores({ p1: 0, p2: 0 });
    setHistory([]);
    setRound(1);
    setQuestion(makeRemeQuestion());
    setAnswers({ p1: null, p2: null });
    setTurn("p1");
    setNotice("");
    setPhase("playing");
  }

  function submitAnswer(answer: number) {
    if (phase !== "playing") return;

    if (mode === "bot") {
      finishBotRound(answer);
      return;
    }

    if (turn === "p1") {
      if (playerOneSubmittedRef.current) return;
      playerOneSubmittedRef.current = true;
      setAnswers({ p1: answer, p2: null });
      setTurn("p2");
      setNotice("Jawaban Player 1 sudah dikunci. Serahkan perangkat ke Player 2.");
      return;
    }

    if (roundResolvedRef.current) return;
    roundResolvedRef.current = true;

    const expected = remeAnswer(question);
    const completeAnswers = { ...answers, p2: answer };
    const p1Correct = completeAnswers.p1 === expected;
    const p2Correct = answer === expected;
    const nextScores = {
      p1: scores.p1 + (p1Correct ? 1 : 0),
      p2: scores.p2 + (p2Correct ? 1 : 0),
    };
    const winner: RoundResult["winner"] =
      p1Correct && !p2Correct ? "p1"
        : p2Correct && !p1Correct ? "p2"
          : "tie";
    const result: RoundResult = {
      round,
      question,
      expected,
      p1Answer: completeAnswers.p1,
      p2Answer: completeAnswers.p2,
      p1Correct,
      p2Correct,
      winner,
    };

    setAnswers(completeAnswers);
    if (p1Correct) {
      setWallet((current) => addRemePoints(current, playerOneName, REME_CORRECT_REWARD));
    }
    if (p2Correct) {
      setWallet((current) => addRemePoints(current, playerTwoName, REME_CORRECT_REWARD));
    }
    setScores(nextScores);
    setHistory((current) => [...current, result]);
    setNotice(
      p1Correct && p2Correct
        ? "Keduanya benar. Masing-masing mendapat satu poin."
        : p1Correct
          ? playerOneName + " benar pada ronde ini."
          : p2Correct
            ? playerTwoName + " benar pada ronde ini."
            : "Belum ada yang benar. Ronde ini tanpa poin.",
    );
    setPhase(
      round >= MAX_ROUNDS || nextScores.p1 >= WINS_TO_FINISH || nextScores.p2 >= WINS_TO_FINISH
        ? "finished"
        : "round-result",
    );
  }

  function nextRound() {
    roundResolvedRef.current = false;
    playerOneSubmittedRef.current = false;
    deadlineRef.current = Date.now() + 8_000;
    setTimeBoostUsed(false);
    setRound((current) => current + 1);
    setQuestion(makeRemeQuestion());
    setAnswers({ p1: null, p2: null });
    setTurn("p1");
    setNotice("");
    setPhase("playing");
  }

  function backToSetup() {
    roundResolvedRef.current = false;
    playerOneSubmittedRef.current = false;
    setPhase("setup");
    setHistory([]);
    setScores({ p1: 0, p2: 0 });
    setAnswers({ p1: null, p2: null });
    setNotice("");
  }

  const nameOne = playerOneName.trim() || "Pemain 1";
  const nameTwo = mode === "bot" ? "Bot" : playerTwoName.trim() || "Pemain 2";
  const pointsOne = wallet.balances[playerWalletKey(nameOne)] ?? 0;
  const pointsTwo = wallet.balances[playerWalletKey(nameTwo)] ?? 0;
  const timeTokens = wallet.extraTimeTokens[playerWalletKey(nameOne)] ?? 0;
  const currentName = turn === "p1" ? nameOne : nameTwo;
  const latest = history[history.length - 1];
  const champion = scores.p1 > scores.p2 ? nameOne : scores.p2 > scores.p1 ? nameTwo : null;

  return (
    <main className="reme-page">
      <header className="reme-topbar">
        <Link href="/" className="hub-brand">GOHOFog<span>•</span></Link>
        <Link href="/" className="reme-back">← ALL GAMES</Link>
      </header>

      <div className="reme-wrap">
        <div className="reme-heading">
          <div className="reme-kicker"><span /> NUMBER DUEL · 3 ROUNDS</div>
          <h1>REME <em>CHALLENGE</em></h1>
          <p>Hitung hasilnya, jawab dengan cepat, dan kumpulkan poin. Tanpa taruhan, hanya adu hitung.</p>
        </div>

        {phase === "setup" ? (
          <section className="reme-panel reme-setup">
            <div className="reme-panel-kicker">SET UP MATCH</div>
            <h2>Choose your match</h2>
            <div className="reme-mode-grid">
              <button
                type="button"
                className={"reme-mode-option" + (modeChoice === "bot" ? " active" : "")}
                onClick={() => setModeChoice("bot")}
              >
                <span className="reme-mode-icon">⌁</span>
                <strong>VS BOT</strong>
                <small>Jawab sebelum batas waktu 8 detik.</small>
              </button>
              <button
                type="button"
                className={"reme-mode-option" + (modeChoice === "local" ? " active" : "")}
                onClick={() => setModeChoice("local")}
              >
                <span className="reme-mode-icon">Ⅱ</span>
                <strong>2 PLAYERS</strong>
                <small>Main bergantian di satu perangkat.</small>
              </button>
            </div>

            <div className="reme-name-grid">
              <label>
                PLAYER 1
                <input value={playerOneName} onChange={(event) => setPlayerOneName(event.target.value.slice(0, 18))} maxLength={18} placeholder="Nama pemain 1" />
              </label>
              {modeChoice === "local" && (
                <label>
                  PLAYER 2
                  <input value={playerTwoName} onChange={(event) => setPlayerTwoName(event.target.value.slice(0, 18))} maxLength={18} placeholder="Nama pemain 2" />
                </label>
              )}
            </div>

            <div className="reme-wallet-store">
              <div className="reme-wallet-balance">
                <span>YOUR WALLET</span>
                <strong>{walletReady ? pointsOne.toLocaleString("id-ID") : "..."} <small>PTS</small></strong>
                <p>{timeTokens} Time Boost token{timeTokens === 1 ? "" : "s"}</p>
              </div>
              <div className="reme-store-item">
                <div>
                  <b>TIME BOOST</b>
                  <small>Tambahan 5 detik saat melawan Bot.</small>
                  <span>Stok sekarang: {timeTokens}</span>
                </div>
                <button type="button" onClick={buyTimeBoost} disabled={!walletReady || pointsOne < REME_EXTRA_TIME_PRICE}>
                  BUY · {REME_EXTRA_TIME_PRICE} PTS
                </button>
              </div>
              <p className="reme-store-note">{shopNotice || "Jawaban benar menghasilkan 10 poin. Poin dan token tersimpan di browser ini."}</p>
            </div>

            <div className="reme-rules">
              <div><b>01</b><span>Dapatkan angka dari 0 sampai 36.</span></div>
              <div><b>02</b><span>Jumlahkan digitnya, lalu ambil sisa pembagian 10.</span></div>
              <div><b>03</b><span>Jawaban benar memberi satu poin. Pertandingan maksimal 3 ronde.</span></div>
            </div>
            <button type="button" className="reme-primary" onClick={startGame}>
              START GAME <span>↗</span>
            </button>
            <div className="reme-rule-example">CONTOH <strong>27</strong> → 2 + 7 = 9 → JAWABAN <strong>9</strong></div>
          </section>
        ) : (
          <section className="reme-match">
            <div className="reme-scoreboard">
              <div className={"reme-player-score" + (mode === "local" && turn === "p1" && phase === "playing" ? " active" : "")}>
                <span>PLAYER 1</span>
                <strong>{nameOne}</strong>
                <small className="reme-bank">{pointsOne.toLocaleString("id-ID")} PTS BANKED</small>
                <b>{scores.p1}</b>
              </div>
              <div className="reme-round-mark">
                <span>ROUND</span>
                <strong>{round}</strong>
                <small>OF 3</small>
              </div>
              <div className={"reme-player-score" + ((mode === "bot" || turn === "p2") && phase === "playing" ? " active" : "")}>
                <span>{mode === "bot" ? "OPPONENT" : "PLAYER 2"}</span>
                <strong>{nameTwo}</strong>
                {mode === "local" && <small className="reme-bank">{pointsTwo.toLocaleString("id-ID")} PTS BANKED</small>}
                <b>{scores.p2}</b>
              </div>
            </div>

            {phase === "playing" ? (
              <div className="reme-panel reme-question-panel">
                <div className="reme-panel-kicker">{mode === "bot" ? "SPEED CHALLENGE · 8 SECONDS" : "PASS-AND-PLAY · HIDE YOUR ANSWER"}</div>
                <h2>{mode === "bot" ? "Solve the number." : currentName + ", your turn."}</h2>
                <div className="reme-question-number">{question}</div>
                <p className="reme-instruction">Jumlahkan semua digit, lalu pilih angka terakhir dari hasilnya (modulo 10).</p>
                {mode === "local" && turn === "p2" && (
                  <div className="reme-pass-note">PLAYER 1 SUDAH MENJAWAB · GILIRAN PLAYER 2</div>
                )}
                <div className="reme-keypad" aria-label="Pilih jawaban 0 sampai 9">
                  {Array.from({ length: 10 }, (_, value) => (
                    <button type="button" key={value} onClick={() => submitAnswer(value)}>{value}</button>
                  ))}
                </div>
                {mode === "bot" && (
                  <button
                    type="button"
                    className="reme-boost-button"
                    onClick={useTimeBoost}
                    disabled={timeBoostUsed || timeTokens <= 0}
                  >
                    {timeBoostUsed ? "TIME BOOST USED" : `USE +5 SECONDS · ${timeTokens} TOKEN${timeTokens === 1 ? "" : "S"}`}
                  </button>
                )}
                <div className="reme-status">{mode === "bot" ? "Pilih jawaban dalam 8 detik." : "Jawaban disembunyikan sampai kedua pemain selesai."}</div>
              </div>
            ) : (
              <div className="reme-panel reme-result-panel">
                <div className="reme-panel-kicker">{phase === "finished" ? "MATCH COMPLETE" : "ROUND COMPLETE"}</div>
                <h2>{phase === "finished" ? champion ? champion + " wins." : "It's a draw." : "Round " + round + " result"}</h2>
                {latest && (
                  <>
                    <div className="reme-equation">
                      <span>{latest.question}</span>
                      <b>→</b>
                      <strong>{latest.expected}</strong>
                    </div>
                    <div className="reme-answer-grid">
                      <div>
                        <small>{nameOne}</small>
                        <strong>{latest.p1Answer === null ? "TIME OUT" : latest.p1Answer}</strong>
                        <span className={latest.p1Correct ? "correct" : "incorrect"}>{latest.p1Correct ? "CORRECT" : "INCORRECT"}</span>
                      </div>
                      <div>
                        <small>{nameTwo}</small>
                        <strong>{latest.p2Answer === null ? "—" : latest.p2Answer}</strong>
                        <span className={latest.p2Correct ? "correct" : "incorrect"}>{latest.p2Correct ? "CORRECT" : "INCORRECT"}</span>
                      </div>
                    </div>
                  </>
                )}
                <p className="reme-result-note">{notice}</p>
                {phase === "finished" ? (
                  <button type="button" className="reme-primary" onClick={backToSetup}>PLAY AGAIN <span>↗</span></button>
                ) : (
                  <button type="button" className="reme-primary" onClick={nextRound}>NEXT ROUND <span>↗</span></button>
                )}
              </div>
            )}

            <div className="reme-history">
              <div className="reme-panel-kicker">ROUND HISTORY</div>
              {history.length === 0 ? (
                <p>Belum ada ronde yang selesai.</p>
              ) : (
                history.map((item) => (
                  <div className="reme-history-row" key={item.round}>
                    <span>ROUND {item.round}</span>
                    <b>{item.question} → {item.expected}</b>
                    <small>{item.winner === "tie" ? "DRAW" : item.winner === "p1" ? nameOne + " +" : nameTwo + " +"}</small>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
        <footer className="reme-footer"><span>GOHOFog · REME NUMBER CHALLENGE</span><span>PLAY FAIR. THINK FAST.</span></footer>
      </div>
    </main>
  );
}
