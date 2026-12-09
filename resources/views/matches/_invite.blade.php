<details class="rp-invite" data-match-invite>
    <summary>Invitar y añadir al calendario</summary>
    <div class="rp-invite__body" data-invite-body>
        <label class="rp-invite__label">Enlace de invitación
            <input type="url" readonly value="{{ route('matches.index', ['invitation' => $match->id]) }}" data-invite-url>
        </label>
        <button type="button" class="btn btn-ghost" data-invite-copy hidden>Copiar enlace</button>
        <p data-invite-status role="status"></p>
        <div data-invite-qr></div>
        <a class="rp-invite__calendar" href="{{ route('matches.calendar', $match) }}">Descargar calendario (.ics)</a>
    </div>
</details>
