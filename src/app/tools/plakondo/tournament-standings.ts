import { Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import type { Standing } from './core/tournament/tournament';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  selector: 'app-tournament-standings',
  template: `
    <table
      [attr.aria-label]="text().standings"
      [attr.title]="presenting() ? null : text().standings"
    >
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">{{ text().teamHeading }}</th>
          @for (column of text().standingColumns; track column.short) {
            <th scope="col" [attr.aria-label]="column.full">
              <abbr [title]="column.full">{{ column.short }}</abbr>
            </th>
          }
        </tr>
      </thead>
      <tbody>
        @for (team of rows(); track team.teamId; let index = $index) {
          <tr>
            <td>{{ index + 1 }}</td>
            <th scope="row">{{ team.teamName }}</th>
            <td>{{ team.wins }}</td>
            <td>{{ team.bonuses }}</td>
            <td>{{ team.pointsConcededOnWins }}</td>
            <td>{{ team.totalPoints }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    :host {
      display: block;
    }
    table {
      border-collapse: collapse;
      width: 100%;
    }
    th,
    td {
      border-bottom: 1px solid var(--line);
      padding: 0.35rem 0.25rem;
      text-align: center;
    }
    th:nth-child(2) {
      text-align: start;
      overflow-wrap: anywhere;
    }
    abbr {
      text-decoration: none;
    }
  `,
})
export class TournamentStandings {
  readonly rows = input.required<readonly Standing[]>();
  readonly presenting = input(false);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
}
