/** Shell state shared by the header, sidebar and keyboard shortcuts. */
class Ui {
  // Open by default on desktop; below 768 px the sidebar is a drawer, closed by default.
  sidebar = $state(matchMedia('(min-width: 769px)').matches);
  shortcuts = $state(false);
}

export const ui = new Ui();
