-- Bedrijfsgegevens van Naald&Raad voor op de factuur, door Judith gemaild op 7 december 2026.
-- KOR: geen btw op de factuur. Judith gaf aan dat dit kan veranderen bij een eigen pand; dan btw_regeling
-- naar 'btw' zetten. Facturen die al gemaakt zijn houden hun eigen vastgelegde gegevens.
--
-- Lokaal toegepast. Op productie alleen na akkoord van John, en pas nadat migratie
-- 20261206000100_account_koppeling_facturen daar staat.
update public.bedrijfsgegevens
set handelsnaam = 'Naald&Raad',
    straat_huisnummer = 'Nieuwe Voorstraat 67',
    postcode = '2203 ZC',
    plaats = 'Noordwijk',
    kvk = '57328145',
    btw_id = null,
    btw_regeling = 'kor'
where id;

-- Controle: één regel met btw_regeling kor en alle velden gevuld.
select handelsnaam, straat_huisnummer, postcode, plaats, kvk, btw_regeling from public.bedrijfsgegevens;
